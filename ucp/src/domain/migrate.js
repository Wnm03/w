// Schema 2: part punya projectId (null = tanpa proyek).
export const SCHEMA_VERSION=2;
export const migratePart=p=>({...p,projectId:p.projectId??null});
export function migrateBackup(data){
 if(data?.schemaVersion!==1||!Array.isArray(data?.stores?.parts))return data;
 return {...data,schemaVersion:SCHEMA_VERSION,stores:{...data.stores,parts:data.stores.parts.map(p=>p&&typeof p==='object'&&!Array.isArray(p)?migratePart(p):p)}};
}
