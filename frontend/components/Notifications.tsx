import {Props,useData} from '../lib/workspace';import {Panel,State,Table} from './Shared';
export default function Notifications({token}:Props){const q=useData<any[]>(token,'/notifications');return <Panel title="Notifications (latest 100)"><State query={q}/><Table rows={q.data||[]} columns={[["Event",r=>r.event_id],["Message",r=>r.message]]}/></Panel>}
