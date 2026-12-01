// 친구 초대 보상 규칙
export const INVITE = {
  /** 초대받은 친구: 3스테이지를 깨면 */
  inviteeTuna: 100,
  inviteeStage: 3,
  /** 초대한 사람: 친구 한 명당 */
  inviterTuna: 150,
  /** 초대 보상을 받을 수 있는 최대 친구 수 */
  maxRewards: 10,
};
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
