import { signIn } from "next-auth/react";

import { EventAction, EventCategory, EventLabel, track } from "../tracking";

interface LoginProps {
    data: {
        email: string;
    };
    serviceUrl: string;
    source: string;
    callbackUrl?: string | null;
}
export const onLoginAction = async ({ data, serviceUrl, source, callbackUrl }: LoginProps) => {
    const origin = new URL(process.env.NEXT_PUBLIC_ROOT_URL! || process.env.NEXT_PUBLIC_API_URL!).origin;
    const result = await signIn("email", {
        redirect: false,
        email: data.email,
        callbackUrl: callbackUrl ?? (source && serviceUrl
            ? `${origin}/api/identity/login?${new URLSearchParams({ serviceUrl, source })}`
            : "/posts"),
    });
    track({
        eventAction: EventAction.Click,
        eventCategory: EventCategory.Auth,
        eventLabel: EventLabel.MagicLink,
    });
    return result;
};

interface RegisterProps {
    data: {
        email: string;
    };
    captchaToken: string;
    callbackUrl?: string | null;
}
export const onRegisterAction = async ({ data, captchaToken, callbackUrl }: RegisterProps) => {
    if (captchaToken) {
        const result = await fetch("/api/validateCaptcha", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ token: captchaToken }),
        }).then((res) => res.json());

        if (!result.success) {
            track({
                eventAction: EventAction.Change,
                eventCategory: EventCategory.Auth,
                eventLabel: 'captcha-failed',
            });
            return;
        }
    }
    const result = await signIn("email", {
        redirect: false,
        email: data.email,
        callbackUrl: callbackUrl || "/publications",
    });

    if (result?.ok) {
        track({
            eventAction: EventAction.Click,
            eventCategory: EventCategory.Auth,
            eventLabel: EventLabel.Registered,
        });
    }
    return result;
}
