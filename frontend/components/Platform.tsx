import {Props,useData} from '../lib/workspace';import {Panel,State,Table} from './Shared';
export default function Platform({token}:Props){const q=useData<any[]>(token,'/platform/organizations');return <Panel title="Platform administration"><State query={q}/><Table rows={q.data||[]} columns={[["Organization",r=>r.name],["Members",r=>r.members],["Projects",r=>r.projects]]}/></Panel>}
