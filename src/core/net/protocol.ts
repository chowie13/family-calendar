// Messages inside the encrypted channel. Requests carry an id; the hub answers with the same id.
// The hub also pushes { push: 'changed' } so open apps sync at once and show changes live.
import type { RevokedNotice } from '../crypto/channel.ts';
import type { HubState } from '../hub.ts';
import type { JoinRequestFields, SyncRequest, SyncResponse } from '../model.ts';

export const PROTOCOL_VERSION = 1;

export type RequestBody =
  | { t: 'join'; name: string; platform: string }
  | { t: 'joinStatus' }
  | { t: 'sync'; req: SyncRequest }
  /** The device taking over the sync role asks the old sync device for everything. */
  | { t: 'handover' };

export type ResponseBody =
  | { t: 'join'; status: JoinRequestFields['status']; code: string; deviceId: string }
  | { t: 'joinStatus'; status: JoinRequestFields['status'] | 'unknown' }
  | { t: 'sync'; res: SyncResponse }
  | { t: 'handover'; state: HubState }
  | { t: 'revoked'; notice: RevokedNotice }
  | { t: 'error'; code: string };

export type ClientMessage = { id: number; body: RequestBody };
export type HubMessage = { re: number; body: ResponseBody } | { push: 'changed' };
