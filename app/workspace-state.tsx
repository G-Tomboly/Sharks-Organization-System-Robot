'use client';
import {createContext,useContext,useState,useRef,useCallback,type Dispatch,type SetStateAction,type ReactNode} from 'react';
const prefix='sharks-sos-view-v1:';
const memory=new Map<string,unknown>();
let generation=0;
const Scope=createContext('');
export function WorkspaceScope({account,children}:{account:string;children:ReactNode}){return <Scope.Provider value={account}>{children}</Scope.Provider>}
export function clearWorkspace(){generation++;memory.clear();try{for(let i=sessionStorage.length-1;i>=0;i--){const k=sessionStorage.key(i);if(k?.startsWith(prefix))sessionStorage.removeItem(k)}}catch{}}
/** Drafts stay in memory; only non-sensitive view preferences may use sessionStorage. */
export function useWorkspaceState<T>(name:string,initial:T|(()=>T),persist=false):[T,Dispatch<SetStateAction<T>>]{
 const scope=useContext(Scope),key=prefix+encodeURIComponent(scope)+':'+name,epoch=useRef(generation);
 const [value,setValue]=useState<T>(()=>{if(scope&&memory.has(key))return memory.get(key) as T;if(scope&&persist){try{const raw=sessionStorage.getItem(key);if(raw!==null)return JSON.parse(raw) as T}catch{}}return typeof initial==='function'?(initial as ()=>T)():initial});
 const latest=useRef(value);
 const set=useCallback<Dispatch<SetStateAction<T>>>((next)=>{if(epoch.current!==generation)return;const v=typeof next==='function'?(next as (old:T)=>T)(latest.current):next;latest.current=v;if(scope){memory.set(key,v);if(persist)try{sessionStorage.setItem(key,JSON.stringify(v))}catch{}}setValue(v)},[key,scope,persist]);
 return [value,set];
}
