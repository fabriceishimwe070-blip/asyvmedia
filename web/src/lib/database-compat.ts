import { rawExecute } from './raw';

/** Database operations that need provider-specific SQL. */
export function decrementCounterSql(table: 'users', column: 'subscribers_count' | 'followers_count'): string {
  // CASE is supported by both SQLite and PostgreSQL and avoids the incompatible
  // SQLite scalar MAX(x, y) / PostgreSQL aggregate MAX(x) distinction.
  return `UPDATE ${table} SET ${column} = CASE WHEN ${column} > 0 THEN ${column} - 1 ELSE 0 END WHERE id = ?`;
}

export async function decrementUserCounter(column: 'subscribers_count' | 'followers_count', userId: number) {
  return rawExecute(decrementCounterSql('users', column), userId);
}
