export interface UserRecord { id: number; name: string }
export interface UserDto { id: number; displayName: string }

// Response serializer used by the NestJS users endpoint.
export function userDto(record: UserRecord): UserDto {
  return { id: record.id, displayName: record.name };
}
