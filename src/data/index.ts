/**
 * Chooses which backend the app runs against.
 *
 * This is the entire swap: point `VITE_DATA_SOURCE` at `supabase`, supply the
 * project URL and anon key, and every screen keeps working unchanged because
 * they all sit behind `HauntDataSource`.
 */

import { config } from '../config'
import type { HauntDataSource } from './dataSource'

export type {
  AppSnapshot,
  DataErrorCode,
  DropResult,
  FriendRequestResult,
  HauntDataSource,
  LocationRequestResult,
  PassResult,
  VisitResult,
} from './dataSource'
export { DataError, toDataError } from './dataSource'

/**
 * Builds the configured backend.
 *
 * Both branches are imported on demand, and neither is cheap: the Supabase
 * adapter pulls in the client library, and the mock one pulls in the fixture
 * photographs. A static import of either put it in every build, including the
 * builds that never touch it. Nothing waits on this — the app is already
 * loading asynchronously at the point it is called.
 */
export async function createDataSource(): Promise<HauntDataSource> {
  if (config.dataSource === 'supabase') {
    const { createSupabaseDataSource } = await import('./supabase/supabaseDataSource')
    return createSupabaseDataSource()
  }
  const { createMockDataSource } = await import('./mockDataSource')
  return createMockDataSource()
}
