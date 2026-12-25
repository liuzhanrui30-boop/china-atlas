import {useLayoutEffect, useRef} from 'react';
import {AppState} from 'react-native';
import {requestReview} from '../modules/atlas-play-review';
import {config} from './hosting';
import {membershipBusy, recentMembership} from './membershipActivity';
import {read, write} from './storage';
import {reviewGate} from './tripCompletion';

// Use the existing no-store health response. No extra Android permissions,
// cookies, account identifiers, trip fields or stored network status.
async function online() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(config.cloud + '/api/health', {cache:'no-store', credentials:'omit',
      referrerPolicy:'no-referrer', redirect:'error', signal:controller.signal});
    return response.ok && (await response.json()).ok === true;
  } finally { clearTimeout(timer); }
}

const ask = reviewGate({read,write}, online, requestReview);

export function useTripReview(blocked:boolean) {
  const generation = useRef(0);
  useLayoutEffect(() => {
    return () => { generation.current++; };
  }, [blocked]);
  return (finished=true) => {
    const event = ++generation.current;
    if (finished && !blocked) void ask(() => generation.current === event &&
      AppState.currentState === 'active' && !membershipBusy() && !recentMembership());
  };
}
