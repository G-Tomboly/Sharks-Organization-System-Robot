'use client';
import {useEffect,useState,useRef,useCallback} from 'react';
import {rpc,errorMessage} from './supabase';
import {fetchEvent,eventCode,type Scope,type EventLive,type Observation,type PitProfile} from './competition-model';
export function useCompetition(scope:Scope){
 const key=scope.season+':'+scope.event;
 const [live,L]=useState<{key:string;data:EventLive}|null>(null),[observations,O]=useState<{key:string;rows:Observation[]}|null>(null),[pits,PT]=useState<{key:string;rows:PitProfile[]}|null>(null),[pitError,PE]=useState(''),[liveError,E]=useState(''),[obsError,OE]=useState(''),[auto,A]=useState(true),[loading,B]=useState(false);
 const liveSeq=useRef(0),obsSeq=useRef(0),pitSeq=useRef(0);
 const reloadLive=useCallback(async()=>{if(!eventCode(scope))return;const seq=++liveSeq.current;B(true);try{const data=await fetchEvent(scope);if(seq===liveSeq.current){L({key,data});E('')}}catch(e){if(seq===liveSeq.current)E(errorMessage(e))}finally{if(seq===liveSeq.current)B(false)}},[key]);
 const reloadObservations=useCallback(async()=>{const seq=++obsSeq.current;try{const rows=await rpc<Observation[]>('sharks_scout_observations_list',{p_season:scope.season,p_event:scope.event});if(seq===obsSeq.current){O({key,rows});OE('')}}catch(e){if(seq===obsSeq.current)OE(errorMessage(e))}},[key]);
 const reloadPits=useCallback(async()=>{const seq=++pitSeq.current;try{const rows=await rpc<PitProfile[]>('sharks_scout_pit_list',{p_season:scope.season,p_event:scope.event});if(seq===pitSeq.current){PT({key,rows});PE('')}}catch(e){if(seq===pitSeq.current)PE(errorMessage(e))}},[key]);
 useEffect(()=>{E('');OE('');PE('');B(false);void reloadPits();void reloadObservations();if(eventCode(scope))void reloadLive();return()=>{++liveSeq.current;++obsSeq.current;++pitSeq.current}},[key,reloadLive,reloadObservations,reloadPits]);
 useEffect(()=>{const id=setInterval(()=>{if(document.visibilityState==='visible'){void reloadObservations();void reloadPits();if(auto&&eventCode(scope))void reloadLive()}},90000);return()=>clearInterval(id)},[key,auto,reloadLive,reloadObservations,reloadPits]);
 return {pits:pits?.key===key?pits.rows:[],pitError,reloadPits,live:live?.key===key?live.data:null,observations:observations?.key===key?observations.rows:[],liveError,obsError,loading,auto,setAuto:A,reloadLive,reloadObservations};
}
