import {useLanguage} from './language';
import {T} from './ui';

export function GovernmentNote(){
  const zh=useLanguage()==='zh';
  return <T raw kind="small">{zh?'China Atlas 不是政府应用。':'China Atlas is not a government app'}</T>;
}
