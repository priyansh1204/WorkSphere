import type {ReactNode} from 'react';
export function Panel({title,children}:{title:string;children:ReactNode}){return <section className="panel"><h3>{title}</h3>{children}</section>}
export function State({query}:{query:any}){return query.isPending?<p>Loading...</p>:query.isError?<p role="alert" className="error-message">{String(query.error)}</p>:null}
export function Table({rows,columns}:{rows:any[];columns:[string,(r:any)=>ReactNode][]}){return <div className="table-wrap"><table><thead><tr>{columns.map(([k])=><th key={k}>{k}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.id??r.event_id??i}>{columns.map(([k,f])=><td key={k}>{f(r)}</td>)}</tr>)}</tbody></table>{!rows.length&&<p>No records found.</p>}</div>}
export function Options({values}:{values:string[]}){return <>{values.map(v=><option key={v} value={v}>{v.replaceAll('_',' ')}</option>)}</>}
