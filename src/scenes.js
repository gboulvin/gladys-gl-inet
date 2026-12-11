// -----------------------------------------------------------------------------
// Scene actions: operations a scene author places in a scene. Each one is
// declared in the manifest `scene_actions` field and handled here, keyed by
// that same `key`; index.js registers every entry with `gladys.onSceneAction`.
//
// The rules that matter:
//   - `fields` arrive RESOLVED (variables substituted, defaults applied);
//   - resolve an object of the declared `outputs` (scalars only);
//   - throwing fails THIS action only: the scene logs it and continues;
//   - never fire a scene event as a consequence of a received action.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { rebootRouter, router, setWifi } from './devices/router.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the router now instead of waiting for the next poll.
  async refresh(gladys, { config }) {
    logger.info('Scene action refresh');
    const { clients } = await router.onPoll(gladys, config);
    return { clients };
  },

  async set_wifi(gladys, { fields, config }) {
    logger.info(`Scene action set_wifi <- ${fields.band} ${fields.enabled}`);
    await setWifi(config, fields.band, fields.enabled === true);
    return { enabled: fields.enabled === true };
  },

  async reboot(gladys, { config }) {
    logger.info('Scene action reboot');
    await rebootRouter(config);
    return { rebooted: true };
  },
};
