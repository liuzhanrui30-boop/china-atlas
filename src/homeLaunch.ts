import type {ComponentProps} from 'react';
import type {Explore, HomeMemory} from './Explore';
import type {HelperTab} from './providerChoice';
import type {PrimaryRoute} from './router';
import {templates} from './homeRoutes';

export type HomeActions = Pick<ComponentProps<typeof Explore>,
  'onCity' | 'onRegion' | 'onSearch' | 'onTemplate' | 'onGuide' | 'onRoutes' | 'onVisa' | 'onPayments' |
  'onTranslate' | 'onFavorite' | 'onSaved' | 'onCities' | 'onPlan' | 'onAccount'> & {
  onTab: (page: PrimaryRoute) => void;
  toggleLanguage: () => void;
};
export type HomeLaunch = {memory: HomeMemory; helperTab: HelperTab; trigger?: string | null; action?: (actions: HomeActions) => void};

// One intent, kept only in this document. Never send the query to a URL or storage.
type Intent = {name: string; query: string};
type FirstActions = Pick<HomeActions, 'onSearch' | 'onGuide' | 'onTemplate' | 'onRoutes' | 'onVisa' |
  'onPayments' | 'onTranslate' | 'onPlan' | 'onAccount' | 'onTab'> & {onRegions: () => void};
export function takeHomeIntent(actions: FirstActions) {
  const host = globalThis as typeof globalThis & {atlasIntent?: Intent};
  const intent = host.atlasIntent;
  if (!intent) return;
  delete host.atlasIntent;
  const {name, query} = intent;
  switch (name) {
    case 'search': return actions.onSearch(query);
    case 'regions': return actions.onRegions();
    case 'routes': return actions.onRoutes();
    case 'route0': case 'route1': return actions.onGuide(templates[Number(name.at(-1))]!);
    case 'plan0': case 'plan1': return actions.onTemplate(templates[Number(name.at(-1))]!);
    case 'plan': return actions.onPlan();
    case 'account': return actions.onAccount();
    case 'visa': return actions.onVisa();
    case 'payments': return actions.onPayments();
    case 'translate': return actions.onTranslate();
    case 'trips': case 'assistant': case 'toolkit': return actions.onTab(name);
  }
}
