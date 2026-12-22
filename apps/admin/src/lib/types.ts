import type { UserRole } from "@open-commerce/shared";

export interface User {
  id: string;
  name: string;
  login: string;
  role: UserRole;
}

export interface AuthSession {
  token: string;
  user: User;
}
