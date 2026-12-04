import classNames from 'classnames';
import { PublicationInfo, SettingsFragmentFragment } from 'letterpad-sdk';
import { cookies, headers } from 'next/headers';
import { ComponentType, FC } from 'react';

import Link from '@/components/Link';

import { AuthButtons } from './authButtons';
import { FollowMe } from './followme';
import { ThemeSwitcher } from './theme-switcher';
import { LetterpadLogo } from '../letterpad-logo';
import { SocialIcons } from '../social-icons';
import { SubscribeModal } from '../subscribe-modal';
import { Menu } from '../../components/menu';
import { ProfileDropdown } from '../../components/profile-dropdown';
import { LogoOrTitle } from '../../components/site-logo';
import { getApiRootUrl, getSessionUrl } from '../../../lib/utils/url';

interface Props {
  settings: SettingsFragmentFragment;
  publication?: PublicationInfo | null;
  isHome?: boolean;
  me: any;
  PreHeader?: ComponentType;
}
export const Navbar: FC<Props> = async ({
  settings,
  publication,
  isHome = false,
  me,
  PreHeader,
}) => {
  const routes = [...settings.menu];
  const isPlatform = !!process.env.LETTERPAD_PLATFORM;
  const session = await getServerSession();
  const logoOrTitle = (
    <LogoOrTitle
      logo={settings.site_logo}
      title={settings.site_title!}
      tagline={settings.site_tagline!}
    />
  );

  return (
    <>
      <div className="relative bg-userbrand bg-cover text-white py-4 px-4 space-y-10">
        <div className="relative mx-auto z-1 max-w-7xl md:px-20 flex justify-between bg-userbrand items-center">
          <LetterpadLogo />
          <div className="lp-header-right flex items-center text-base leading-5 gap-5">
            {!session?.user ? (
              <>
                {isPlatform && <AuthButtons />}
                <ThemeSwitcher />
              </>
            ) : (
              <>
                {isPlatform && <FollowMe username={me.username} />}
                <ThemeSwitcher />
                {isPlatform && <ProfileDropdown />}
              </>
            )}
          </div>
        </div>
        {PreHeader && <PreHeader />}
        <div
          className={classNames(
            // Because PreHeader can be absolute,
            // we set this to relative to make sure the menu is not
            // hidden behind the PreHeader
            'relative mx-auto z-1 max-w-7xl md:px-20 space-y-10',
            {
              hidden: !isHome,
            }
          )}
        >
          <header
            className={classNames(
              'flex items-center justify-between flex-col md:flex-row md:gap-0 gap-8',
              {
                hidden: !isHome,
              }
            )}
          >
            <div className="flex gap-1 items-center">
              <Link href="/" aria-label={settings.site_title!}>
                {logoOrTitle}
              </Link>
            </div>
            <div
              className={classNames(
                'lp-header-right items-center text-base leading-5 gap-4 flex'
              )}
            >
              <SubscribeModal settings={settings} />
              <SocialIcons me={me} />
            </div>
          </header>
          {isHome && <Menu routes={routes} />}
        </div>
      </div>
      {isHome && (
        <div className="bg-slate-900  bg-cover text-slate-300 py-10">
          <div className="px-4 flex text-center justify-center mx-auto">
            <span
              className="max-w-4xl md:text-lg font-sans"
              dangerouslySetInnerHTML={{
                __html:
                  settings.site_description ||
                  settings.site_tagline ||
                  publication?.name ||
                  me.name,
              }}
            />
          </div>
        </div>
      )}
    </>
  );
};

export const getServerSession = async () => {
  const requestCookies = cookies();
  const clientToken = requestCookies.get(
    '__Host-letterpad-client-session'
  )?.value;
  const secret = process.env.LETTERPAD_SSO_SECRET;

  if (clientToken && secret) {
    const requestHeaders = headers();
    const host = (
      requestHeaders.get('x-forwarded-host') ?? requestHeaders.get('host')
    )
      ?.split(',')[0]
      .trim();
    const protocol = (
      requestHeaders.get('x-forwarded-proto') ??
      (process.env.NODE_ENV === 'development' ? 'http' : 'https')
    )
      .split(',')[0]
      .trim();

    if (host && protocol === 'https') {
      try {
        const response = await fetch(
          new URL('/api/sso/session', getApiRootUrl()),
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${secret}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              origin: `https://${host}`,
              token: clientToken,
            }),
            cache: 'no-store',
            redirect: 'error',
            signal: AbortSignal.timeout(5000),
          }
        );
        const session = await response.json();
        if (response.ok && session?.user) return session;
      } catch {
        // Fall back to the legacy admin session lookup below.
      }
    }
  }

  try {
    const sessionURL = getSessionUrl();
    const res = await fetch(sessionURL, {
      headers: { cookie: requestCookies.toString() },
    });
    const session = await res.json();
    return session.user ? (session as { user: any }) : null;
  } catch (e) {
    // eslint-disable-next-line no-console
  }
};
