import { EventAction, EventCategory, EventLabel } from 'ui/dist/isomorphic.mjs';

import { sendAnalyticsEvent } from './analytics';

interface EventInfo {
  eventCategory: EventCategory;
  eventAction: EventAction;
  eventLabel: EventLabel | string;
}

export const track = (info: EventInfo) => {
  sendAnalyticsEvent('GAEvent', {
    eventAction: info.eventAction,
    eventCategory: info.eventCategory,
    eventLabel: info.eventLabel,
  });
};

export { EventAction, EventCategory, EventLabel };
