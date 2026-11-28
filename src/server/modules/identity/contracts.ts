export interface AdminActor {
  id: string;
  fullName: string;
  role: "ADMIN";
}

export const ADMIN_COOKIE = "naypolika_admin_session";
export const ADMIN_SESSION_SECONDS = 8 * 60 * 60;
