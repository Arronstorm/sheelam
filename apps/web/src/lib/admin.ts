"use client";
import useSWR, { mutate } from "swr";
import { request } from "./api";

/** Whether the signed-in person can open the admin portal. */
export function useMe(enabled = true) {
  return useSWR<{ admin: boolean }>(enabled ? "/api/me" : null, (url: string) => request<{ admin: boolean }>(url), { revalidateOnFocus: false });
}

export interface AdminOverview {
  users: number;
  newToday: number;
  newThisWeek: number;
  newThisMonth: number;
  activeToday: number;
  activeThisWeek: number;
  telegramConnected: number;
  remindersOn: number;
  blocked: number;
  resetRequestsWaiting: number;
  emailReset: boolean;
  signupsPerDay: { date: string; count: number }[];
}

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  joinedAt: string;
  lastSeenAt: string | null;
  telegram: boolean;
  reminders: boolean;
  blocked: boolean;
  admin: boolean;
  you: boolean;
}

export interface AdminUserPage { total: number; page: number; pages: number; users: AdminUser[] }

export interface ResetRequest {
  id: string;
  userId: string;
  name: string;
  email: string;
  /** "email", "telegram", "email+telegram", or null when no link could be sent */
  sentVia: string | null;
  createdAt: string;
  handledAt: string | null;
}

const fetcher = <T,>(url: string) => request<T>(url);
const OVERVIEW = () => `/api/admin/overview?tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`;
const REQUESTS = "/api/admin/reset-requests";
const usersKey = (q: string, page: number) => `/api/admin/users?q=${encodeURIComponent(q)}&page=${page}`;

export const useAdminOverview = () => useSWR<AdminOverview>(OVERVIEW(), fetcher);
export const useAdminUsers = (q: string, page: number) => useSWR<AdminUserPage>(usersKey(q, page), fetcher, { keepPreviousData: true });
export const useResetRequests = () => useSWR<ResetRequest[]>(REQUESTS, fetcher);

/** After a change, refresh everything the portal shows. */
const refreshAll = () => mutate((key) => typeof key === "string" && key.startsWith("/api/admin/"));

async function act<T>(path: string, init: RequestInit = { method: "POST" }) {
  const res = await request<T>(path, init);
  await refreshAll();
  return res;
}

export const makeResetLink = (id: string) => act<{ url: string; expiresAt: string }>(`/api/admin/users/${id}/reset-link`);
export const signOutEverywhere = (id: string) => act<{ signedOut: number }>(`/api/admin/users/${id}/sign-out`);
export const blockUser = (id: string) => act(`/api/admin/users/${id}/block`);
export const unblockUser = (id: string) => act(`/api/admin/users/${id}/unblock`);
export const deleteUserAccount = (id: string, confirmEmail: string) => act(`/api/admin/users/${id}`, { method: "DELETE", body: JSON.stringify({ confirmEmail }) });
export const markRequestDone = (id: string) => act(`/api/admin/reset-requests/${id}/done`);
