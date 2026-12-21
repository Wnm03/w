// ai-web-search.js — S3571: pencarian web untuk provider ChatGPT, Groq, OpenRouter (dulu hanya Claude & Gemini).
//
// KENAPA ADA: fitur "Cek Update via AI" (harga emas/nisab/zakat/tarif SIM, harga BBM, harga pasar produk, biaya
// sekolah, IHSG) semuanya lewat callAIProviderRaw(..., {webSearch:true}). Dulu provider berformat OpenAI ditolak
// ("belum didukung") sehingga begitu kuota Gemini habis, fitur itu buntu walau pengguna punya key ChatGPT/Groq/
// OpenRouter — dan failover (S3435) tak punya cadangan yang boleh dipakai untuk fitur web. Modul ini menutup celah itu.
//
// Pencarian dijalankan di SISI SERVER provider (bukan alat buatan app), jadi tanpa CORS/proxy tambahan:
//   - ChatGPT   : Responses API  POST /v1/responses  + tools:[{type:'web_search'}]  (model gpt-5-mini bisa dioverride D.profile.openaiModel)
//   - Groq      : chat completions dgn openai/gpt-oss-120b + tools:[{type:'browser_search'}] (S3579: groq/compound-mini dihentikan 21 Sep 2026; override D.profile.groqWebModel)
//   - OpenRouter: chat completions + tools:[{type:'openrouter:web_search'}] (server tool; biaya pencarian dipotong dari kredit
//                 OpenRouter walau modelnya :free)
// Butir [VERIFIKASI]: bentuk balasan sungguhan tiap provider belum bisa diuji di sandbox (tanpa internet) -> uji di HP.
//
// Murni: penyusun body + pembaca balasan tidak menyentuh jaringan/DOM (diuji node:test). Hanya call() yang memanggil fetch.
// Tambahan jujur: tiap hasil membawa `searched` (true/false) = apakah balasan MEMUAT jejak pencarian web. Bila false, via-line
// memberi peringatan bahwa angka bisa berasal dari memori model (yang bisa basi) — pengguna tetap harus memverifikasi sumbernya.

const AIWebSearch = {
  OPENAI_URL: 'https://api.openai.com/v1/responses',
  GROQ_WEB_MODEL: 'openai/gpt-oss-120b',
  OPENROUTER_MAX_RESULTS: 5,
  TIMEOUT_MS: 90000, // pencarian + penalaran bisa 30-60 dtk; batas 45 dtk milik chat terlalu ketat

  // Provider yang dilayani modul ini (yang BUKAN claude/gemini). Kunci = id provider di AIFailover.
  supports(provider) { return provider === 'openai' || provider === 'groq' || provider === 'openrouter'; },

  _model(provider) {
    const prof = (typeof D !== 'undefined' && D && D.profile) ? D.profile : {};
    if (provider === 'groq') return String(prof.groqWebModel || '').trim() || AIWebSearch.GROQ_WEB_MODEL;
    if (typeof openaiModel === 'function') return openaiModel(provider);
    return String(prof[provider === 'openai' ? 'openaiModel' : provider + 'Model'] || '').trim() || (provider === 'openai' ? 'gpt-5-mini' : '');
  },

  _msgs(messages) {
    return (Array.isArray(messages) ? messages : []).map((m) => ({ role: m && m.role === 'assistant' ? 'assistant' : 'user', content: String(m && m.content != null ? m.content : '') }));
  },

  // -> { url, body } (url null = pakai endpoint chat completions milik provider, lewat compatEndpoint()).
  build(provider, systemPrompt, messages, maxTokens) {
    const msgs = AIWebSearch._msgs(messages);
    const mt = Number(maxTokens) || 4096;
    const model = AIWebSearch._model(provider);
    if (provider === 'openai') {
      // Keluarga gpt-5/o-series = model penalaran: max_output_tokens ikut dipakai "berpikir" (lantai 4096) & web_search
      // butuh effort di atas 'minimal' (dokumentasi OpenAI) -> 'low'. Model non-penalaran menolak parameter reasoning.
      const body = { model, instructions: String(systemPrompt || ''), input: msgs, tools: [{ type: 'web_search' }], max_output_tokens: Math.max(mt, 4096) };
      if (/^(gpt-5|o\d)/i.test(model)) body.reasoning = { effort: 'low' };
      return { url: AIWebSearch.OPENAI_URL, body };
    }
    const all = [{ role: 'system', content: String(systemPrompt || '') }].concat(msgs);
    // S3579: browser_search hanya didukung gpt-oss-20b/120b/safeguard-20b; reasoning_effort wajib low|medium|high ('low' disarankan Groq untuk pencarian).
    if (provider === 'groq') return { url: null, body: { model, messages: all, max_completion_tokens: Math.max(mt, 2048), reasoning_effort: 'low', tool_choice: 'required', tools: [{ type: 'browser_search' }] } };
    // openrouter
    return { url: null, body: { model, messages: all, max_tokens: Math.max(mt, 1024), tools: [{ type: 'openrouter:web_search', parameters: { max_results: AIWebSearch.OPENROUTER_MAX_RESULTS } }] } };
  },

  // -> { text, searched, incomplete }. Tidak pernah melempar.
  parse(provider, data) {
    const out = { text: '', searched: false, incomplete: false };
    try {
      if (provider === 'openai') {
        const items = Array.isArray(data && data.output) ? data.output : [];
        out.searched = items.some((it) => it && it.type === 'web_search_call');
        const parts = [];
        items.forEach((it) => {
          if (it && it.type === 'message' && Array.isArray(it.content)) it.content.forEach((c) => { if (c && c.type === 'output_text' && c.text) parts.push(String(c.text)); });
        });
        out.text = parts.join('\n').trim();
        if (!out.text && typeof (data && data.output_text) === 'string') out.text = data.output_text.trim();
        out.incomplete = !!(data && data.status === 'incomplete');
        return out;
      }
      const ch = data && data.choices && data.choices[0];
      const msg = (ch && ch.message) || {};
      out.text = String(msg.content == null ? '' : msg.content).trim();
      out.incomplete = !!(ch && ch.finish_reason === 'length');
      // S3579: browser_search menandai sitasi 【n†Lx-Ly】 di teks; executed_tools tetap dicek (format Compound lama).
      if (provider === 'groq') out.searched = (Array.isArray(msg.executed_tools) && msg.executed_tools.length > 0) || /【\d+†/.test(out.text);
      else out.searched = Array.isArray(msg.annotations) && msg.annotations.some((a) => a && a.type === 'url_citation');
      // S3580: penanda sitasi 【n†Lx-Ly】 dibuang dari teks setelah "searched" ditentukan, supaya tak bocor ke sumber/kartu di UI (JSON tetap valid).
      if (provider === 'groq') out.text = out.text.replace(/\s*【[^】]*】/g, '').trim();
    } catch (e) { void e; }
    return out;
  },

  // callAIProviderOnce-compatible: {ok:true,text,model,searched} | {ok:false,errMsg,status,code}
  async call(provider, apiKey, systemPrompt, messages, maxTokens) {
    if (!AIWebSearch.supports(provider)) return { ok: false, errMsg: 'provider ' + provider + ' tidak didukung modul pencarian web' };
    try {
      const { url, body } = AIWebSearch.build(provider, systemPrompt, messages, maxTokens);
      const target = url || (typeof compatEndpoint === 'function' ? compatEndpoint(provider) : 'https://api.openai.com/v1/chat/completions');
      const init = { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey }, body: JSON.stringify(body) };
      let x;
      if (typeof AIToolLimits !== 'undefined' && AIToolLimits.fetchJson) x = await AIToolLimits.fetchJson(target, init, AIWebSearch.TIMEOUT_MS);
      else { const res = await fetch(target, init); x = { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})) }; if (!x.ok) x.errMsg = x.data && x.data.error && x.data.error.message; }
      if (!x.ok) return { ok: false, errMsg: x.errMsg || (x.data && x.data.error && x.data.error.message) || ('HTTP ' + x.status), status: x.status, code: x.code };
      const p = AIWebSearch.parse(provider, x.data);
      if (!p.text) return { ok: false, errMsg: p.incomplete ? 'balasan terpotong sebelum selesai (batas token) — coba lagi' : 'balasan ' + AIWebSearch.label(provider) + ' kosong' };
      return { ok: true, text: p.text, model: body.model, searched: p.searched, web: true };
    } catch (e) {
      return { ok: false, errMsg: (e && e.message) || 'koneksi bermasalah' };
    }
  },

  label(provider) { return typeof AIFailover !== 'undefined' ? AIFailover.label(provider) : String(provider || 'AI'); },

  // Tip untuk ujung pesan galat (dipakai aiErrorHint di ai-chat.js): limit/saldo habis atau server sibuk, sedangkan
  // "Cadangan otomatis" (failover S3435) masih mati -> tunjukkan jalan keluarnya. Kosong bila failover sudah menyala.
  failoverTip(status) {
    const s = Number(status);
    if (!(s === 429 || s === 402 || s >= 500)) return '';
    if (typeof AIFailover === 'undefined' || AIFailover.enabled()) return '';
    return ' · Tip: untuk chat, nyalakan "Cadangan otomatis" di Pengaturan → AI Asisten & isi key provider lain (Groq/OpenRouter/ChatGPT/Claude) supaya otomatis pindah saat limit habis.';
  },

  // Teks satu baris (polos, belum di-escape) di bawah hasil cek: siapa yang menjawab + peringatan bila tak ada jejak pencarian.
  viaLine(r, primary) {
    if (!r || !r.ok) return '';
    const via = r.fellBack && r.via ? r.via : primary;
    let s = r.fellBack && r.via
      ? '↪️ Dijawab oleh ' + AIWebSearch.label(via) + ' (' + AIWebSearch.label(r.primary || primary) + ' sedang tidak bisa dipakai)'
      : '🤖 Dicek oleh ' + AIWebSearch.label(via);
    if (r.searched === false) s += ' · ⚠️ tidak terdeteksi pencarian web pada balasan ini, angka bisa berasal dari memori model — verifikasi ke sumber resmi';
    return s;
  },
};
// Label provider untuk pesan galat fitur AI (dulu di 5 tempat hard-code `provider==='gemini'?'Gemini':'Claude'`).
function aiProviderLabel(provider) { return AIWebSearch.label(provider); }
if (typeof window !== 'undefined') { window.AIWebSearch = AIWebSearch; window.aiProviderLabel = aiProviderLabel; }
