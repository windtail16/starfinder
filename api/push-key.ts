/* 맑은 밤 알림: 브라우저가 구독할 때 쓰는 VAPID 공개 키 (Vercel 환경변수 VAPID_PUBLIC_KEY) */
import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'public, s-maxage=3600');
  res.json({ key: process.env.VAPID_PUBLIC_KEY ?? null });
}
