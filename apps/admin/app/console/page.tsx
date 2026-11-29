import Link from 'next/link';

export const metadata = { title: 'Console' };

const LINKS = [
  {
    href: '/console/content',
    label: 'Website content',
    text: 'FAQ, section pages, legal pages, membership and subscription.',
  },
  { href: '/console/users', label: 'Users', text: 'Accounts and roles.' },
  { href: '/console/audit', label: 'Audit log', text: 'Security events, read only.' },
];

export default function ConsolePage() {
  return (
    <section>
      <h1 className="font-serif text-3xl font-bold text-navy-900">Admin console</h1>
      <p className="mt-3 max-w-2xl text-navy-800">
        You are signed in with a platform administrator account.
      </p>
      <ul className="mt-6 space-y-2">
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="font-semibold text-navy-900 underline underline-offset-4"
            >
              {link.label}
            </Link>{' '}
            <span className="text-navy-700">{link.text}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
