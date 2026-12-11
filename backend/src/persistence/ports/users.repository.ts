import type { TrustLevel, User } from "src/domain/user.entity";

export const USERS_REPOSITORY = Symbol("USERS_REPOSITORY");

export interface UserAdminCriteria {
  query?: string;
  role?: User["role"];
  trustLevel?: TrustLevel;
  page: number;
  pageSize: number;
}

export interface UserPage {
  items: User[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface UsersRepository {
  findById(id: string): Promise<User | null>;
  /** The lookup every authenticated request performs. */
  findByEmail(email: string): Promise<User | null>;
  findByPhone(phone: string): Promise<User | null>;

  findManyByIds(ids: string[]): Promise<Map<string, User>>;
  findForAdmin(criteria: UserAdminCriteria): Promise<UserPage>;
  countByRole(role: User["role"]): Promise<number>;
  /** Live (not deleted) accounts with this role, e.g. every super admin. */
  findByRole(role: User["role"]): Promise<User[]>;

  create(user: User): Promise<User>;
  update(id: string, patch: Partial<User>): Promise<User>;
  setTrustLevel(id: string, level: TrustLevel): Promise<User>;

  softDelete(id: string): Promise<void>;
}
