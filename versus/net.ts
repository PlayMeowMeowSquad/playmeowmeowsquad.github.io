// 냥냥 대결 — 온라인 연결 (Supabase Realtime 'broadcast' 채널)
// 데이터베이스에는 아무것도 저장하지 않는다. 같은 방 코드 채널에 들어온 두 기기가 메시지만 주고받는다.
// 방장: 전투를 직접 계산하고 화면 상태(Snap)를 0.1초마다 보낸다.
// 참가자: 손가락 입력만 보내고, 받은 상태를 그린다.
import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import { CLOUD } from '../src/cloudConfig';

// 방마다 연결을 새로 만든다 (같은 연결에 같은 방 채널을 두 번 열면 앞엣것이 닫힌다)
function client(): SupabaseClient {
  return createClient(CLOUD.url, CLOUD.anonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'catwar.versus' } });
}

export type Msg = { ev: string; data: unknown };

export interface Room {
  code: string;
  send(ev: string, data: unknown): void;
  close(): void;
}

export function makeCode(): string {
  const A = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // 헷갈리는 0/O, 1/I/L 빼기
  let s = '';
  for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)];
  return s;
}

/** 방 채널에 들어간다. 연결되면 resolve */
export function joinRoom(code: string, onMsg: (m: Msg) => void, onDrop: (why: string) => void): Promise<Room> {
  return new Promise((resolve, reject) => {
    const sb = client();
    const ch: RealtimeChannel = sb.channel(`mms-versus-${code}`, { config: { broadcast: { self: false, ack: false } } });
    let done = false;
    let closing = false;
    ch.on('broadcast', { event: '*' }, (p) => onMsg({ ev: p.event, data: p.payload }));
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED' && !done) {
        done = true;
        resolve({
          code,
          send: (ev, data) => { void ch.send({ type: 'broadcast', event: ev, payload: data }); },
          close: () => { closing = true; void sb.removeChannel(ch); sb.realtime.disconnect(); },
        });
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        if (!done) { done = true; reject(new Error(status)); } else if (!closing) onDrop(status);
      }
    });
    setTimeout(() => { if (!done) { done = true; reject(new Error('연결 시간 초과')); } }, 10000);
  });
}
