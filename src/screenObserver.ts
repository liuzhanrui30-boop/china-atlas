import {createContext} from 'react';
import type {Place} from './catalogTypes';
import type {HomeActions} from './homeLaunch';
import type {Preferences} from './planner';

type Actions = Pick<HomeActions, 'onCity' | 'onPlan' | 'onAccount'> & {
  onPlace: (place: Place) => void;
  scrollTo: (y: number) => void;
  onBuild: (preferences: Preferences, pins: string[]) => boolean | undefined;
};

// Only the simulator entry supplies a provider. Keep navigation and native
// heading layout separate so that requesting a screen cannot confirm it.
export const ScreenObserver = createContext<{
  connect: (screen: string, actions: Actions) => () => void;
  pinned: (text: string) => void;
  heading: (text: string) => void;
} | null>(null);
