export type Side = 'LOCAL' | 'FOREIGNER';
export type Role = 'USER' | 'ADMIN';

export interface Profile {
  id: string;
  displayName: string;
  age: number;
  bio?: string | null;
  photoUrl?: string | null;
  languages: string[];
  intentions: string[];
}

export interface Verification {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  note?: string | null;
}

export interface User {
  id: string;
  email: string;
  name?: string | null;
  role: Role;
  side: Side;
  country?: string | null;
  city?: string | null;
  isVerified: boolean;
  isBanned?: boolean;
  hasPassword?: boolean;
  profile?: Profile | null;
  wallet?: { coinBalance: number } | null;
  verification?: Verification | null;
}

export interface Person {
  id: string;
  name?: string | null;
  isVerified?: boolean;
  side?: Side;
  country?: string | null;
  city?: string | null;
  profile?: Profile | null;
}

export interface Plan {
  id: string;
  hostId: string;
  title: string;
  category: string;
  description: string;
  startsAt: string;
  zone: string;
  exactAddress?: string | null;
  status: 'OPEN' | 'MATCHED' | 'CANCELLED';
  host: Person;
  _count?: { applications: number };
  match?: { id: string; hostId: string; guestId: string; conversation?: { id: string } | null } | null;
}

export interface Application {
  id: string;
  planId: string;
  applicantId: string;
  message: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: string;
  applicant?: Person;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  translatedBody?: string | null;
  createdAt: string;
  sender?: Person;
}

export interface ConversationItem {
  id: string;
  plan: { id: string; title: string; startsAt: string; zone: string; category: string };
  other: Person;
  lastMessage?: Message | null;
  createdAt: string;
}

export interface Gift {
  code: string;
  name: string;
  coins: number;
}

export interface LedgerEntry {
  id: string;
  delta: number;
  balanceAfter: number;
  type: string;
  note?: string | null;
  createdAt: string;
}

export interface Order {
  id: string;
  status: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  amountCents: number;
  currency: string;
  provider: string;
  createdAt: string;
  product?: { name: string; coins: number };
  user?: { id: string; email: string; name?: string | null };
}

export interface Payout {
  id: string;
  userId: string;
  coins: number;
  status: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'PAID';
  note?: string | null;
  createdAt: string;
  user?: { id: string; email: string; name?: string | null; country?: string | null };
}

export interface Report {
  id: string;
  reporterId: string;
  targetId: string;
  reason: string;
  details?: string | null;
  status: 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
  reporter?: { id: string; email: string; name?: string | null };
  target?: { id: string; email: string; name?: string | null };
}

export interface VerificationItem {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  note?: string | null;
  createdAt: string;
  user: User;
}
