// Schema 2: part punya projectId (null = tanpa proyek). Schema 3: store cuttingProfiles. Schema 4: store materialVariants. Schema 5: store simulations.
export const SCHEMA_VERSION=5;
export const migratePart=p=>({...p,projectId:p.projectId??null});
export function migrateBackup(data){
 let v=data?.schemaVersion,stores=data?.stores;
 if(v===1&&Array.isArray(stores?.parts)){v=2;stores={...stores,parts:stores.parts.map(p=>p&&typeof p==='object'&&!Array.isArray(p)?migratePart(p):p)};}
 if(v===2&&stores&&typeof stores==='object'){v=3;stores={...stores,cuttingProfiles:[]};}
 if(v===3&&stores&&typeof stores==='object'){v=4;stores={...stores,materialVariants:[]};}
 if(v===4&&stores&&typeof stores==='object'){v=5;stores={...stores,simulations:[]};}
 return v===data?.schemaVersion?data:{...data,schemaVersion:v,stores};
}
