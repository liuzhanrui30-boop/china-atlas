import {canSignIn,useMethods} from './AssistantAccess';
import {useHelperStatus} from './helperStatus';
import {Credits} from './TravelKit';

// Read the same status as account settings, including existing purchases
// even when the catalogue is closed. Keep this out of the Toolkit chunk.
export function WebCredits(props:React.ComponentProps<typeof Credits>){
  const {status,providers,lost}=useHelperStatus(),methods=useMethods(status);
  const questions=!!status?.enabled&&!lost&&!providers?.questionsClosed&&(canSignIn(methods)||status.identityVerified);
  const billing=!!status&&(questions&&(status.billing??status.playBilling)||status.member||!!status.passes?.length||
    status.playSubscription||!!status.appleSubscription);
  const appleTerms=!!(status?.appleSubscription||status?.passes?.some(p=>p.store==='apple')||
    status?.appStoreURL&&!status.playSubscription);
  return <Credits {...props} questions={questions} billing={billing} appleTerms={appleTerms}/>;
}
