import {useQuery,useQueryClient} from '@tanstack/react-query';
import {apiRequest} from './api';
export type Props={token:string;role:string;userId:number;platformAdmin?:boolean;run:(fn:()=>Promise<unknown>)=>Promise<void>};
export function useData<T=any>(token:string,path:string,enabled=true){return useQuery<T>({queryKey:[token,path],queryFn:()=>apiRequest<T>(path,token),enabled:!!token&&enabled,refetchInterval:5000,retry:false});}
export const send=(token:string,path:string,method:string,body?:unknown)=>apiRequest(path,token,{method,body:body===undefined?undefined:JSON.stringify(body)});
export const manager=(role:string)=>['owner','manager'].includes(role);
export const date=(v:any)=>v?String(v).slice(0,10):'';
export const statuses=['TODO','IN_PROGRESS','DONE'];
export const priorities=['LOW','MEDIUM','HIGH','URGENT'];
