const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const maxSignatureFile=1024*1024;
export function signatureSetting(result){
 if(!result||!Object.hasOwn(result,'active_asset_id')||!(result.active_asset_id===null||uuid.test(result.active_asset_id)))throw Error('INVALID_SETTING');
 return result.active_asset_id;
}
export async function prepareSignatureFile(file){
 if(!file||!['image/png','image/jpeg'].includes(file.type)||file.size<1||file.size>maxSignatureFile)throw Error('INVALID_FILE');
 const bytes=new Uint8Array(await file.arrayBuffer());let text='';
 for(let i=0;i<bytes.length;i+=16384)text+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return btoa(text);
}
export async function loadSavedSignature(value){
 if(value?.state==='unsigned')return null;
 if(value?.state!=='signed'||value.mime!=='image/png'||typeof value.base64!=='string'||!value.base64||value.base64.length>174764||value.base64.length%4!==0||!/^[a-z0-9+/]+={0,2}$/i.test(value.base64))throw Error('INVALID_IMAGE');
 const bytes=Uint8Array.from(atob(value.base64),c=>c.charCodeAt(0));
 if(bytes.length<67||bytes.length>131072||![137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))throw Error('INVALID_IMAGE');
 const view=new DataView(bytes.buffer),width=view.getUint32(16),height=view.getUint32(20);
 if(!width||!height||width>768||height>256)throw Error('INVALID_IMAGE');
 const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));
 try{const image=new Image();image.src=url;await image.decode();if(image.naturalWidth!==width||image.naturalHeight!==height)throw Error('INVALID_IMAGE');return {image,release:()=>URL.revokeObjectURL(url)};}
 catch(e){URL.revokeObjectURL(url);throw e;}
}
