import { userDto, type UserRecord } from './user-dto.ts';

export function users(records: UserRecord[]) {
  return records.map(userDto);
}
