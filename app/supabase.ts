'use client';
import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import type {Board} from './model';
export type Access={signed_in:boolean;email:string|null;role:'admin'|'member'|null;can_edit:boolean;can_read:boolean;public_read:boolean};
export type Member={user_id:string;email:string;role:'admin'|'member'};
let client:SupabaseClient|undefined;
export function getClient(){
 if(client)return client;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL||'';
 const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'';
 if(!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test(url)||url.includes('SEU-PROJETO')||!key||key.includes('COLE_AQUI'))throw new Error('Configure a URL e a chave pública do Supabase no arquivo .env.local.');
 let publicKey=key.startsWith('sb_publishable_');
 if(!publicKey){try{publicKey=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon'}catch{}}
 if(!publicKey)throw new Error('Use somente a chave publishable ou anon, nunca uma chave secreta.');
 client=createClient(url,key);
 return client;
}
export async function rpc<T>(name:string,args:Record<string,unknown>={}):Promise<T>{
 const {data,error}=await getClient().rpc(name,args);
 if(error)throw new Error(error.message);
 return data as T;
}
export const access=()=>rpc<Access>('sharks_access');
export class BoardError extends Error {constructor(message:string,public status:number){super(message)}}
function checked<T>(value:T & {error?:string;status?:number}):T{
 if(!value)throw new Error('Banco não inicializado. Execute banco-supabase.sql.');
 if(value.error)throw new BoardError(value.error,value.status||400);
 return value;
}
export async function readBoard(){return checked(await rpc<{data:Board;revision:number;error?:string;status?:number}>('sharks_read'))}
export async function saveBoard(data:Board,revision:number){return checked(await rpc<{revision:number;error?:string;status?:number}>('sharks_save',{p_body:data,p_revision:revision}))}
export const errorMessage=(e:unknown)=>e instanceof Error?e.message:'Não foi possível concluir a operação.';
