export interface AdminActor {
  id: string;
  fullName: string;
  role: "ADMIN";
}

export interface CustomerProfileDTO {
  fullName: string;
  mobile: string;
  createdAt: string;
}

export const ADMIN_COOKIE = "naypolika_admin_session";
export const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
