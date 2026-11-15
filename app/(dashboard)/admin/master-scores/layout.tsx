import React from 'react';
import { requireAdmin } from '@/lib/auth-server';
import { redirect } from 'next/navigation';

// Drive conversion and native readback can take longer than a normal page request.
export const maxDuration = 120;

export default async function MasterScoresLayout({ children }: { children: React.ReactNode }) {
  try {
    await requireAdmin();
  } catch (error) {
    redirect('/principal');
  }
  return <>{children}</>;
}
