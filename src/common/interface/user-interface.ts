import { Gender } from "./auth-interface";

export interface IPublicUserProfile {
    id: string;
    username: string;
    displayName: string;
    avatarUrl?: string | null;
    bio?: string | null;
    gender?: string | null;
    dateOfBirth?: string | null;
}

export interface IEditProfileForm {
    fullName: string;
    displayName: string;
    bio: string;
    gender: Gender | string;
    dateOfBirth: string;
    phone: string;
    username?: string;
    email?: string;
    isActive?: boolean;
    createdAt?: string;
    updatedAt?: string;
}

export interface IUpdateMyProfilePayload {
    displayName?: string;
    bio?: string | null;
    avatarUrl?: string | null;
    dateOfBirth?: string | null;
    gender?: Gender | string;
    email?: string;
    phone?: string | null;
}
