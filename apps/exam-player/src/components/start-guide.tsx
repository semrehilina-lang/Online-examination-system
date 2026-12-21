'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@oes/ui';
import { KeyRound, Link2, MonitorSmartphone } from 'lucide-react';

const ways = [
  {
    icon: MonitorSmartphone,
    title: 'From the Student Portal',
    text: 'Sign in to the Student Portal and choose Start next to your exam. It opens here.',
  },
  {
    icon: KeyRound,
    title: 'With an exam slip',
    text: 'Use the exam ID and secret printed on the slip your institution gave you.',
  },
  {
    icon: Link2,
    title: 'With a link and access code',
    text: 'Open the link from your institution and enter the access code announced in the room.',
  },
];

/**
 * Entry page of the Exam Player. The three sign-in methods (SECURITY_ARCHITECTURE.md 4.5)
 * arrive with their contracts in frontend stage F5; until then this page only explains them.
 */
export function StartGuide() {
  return (
    <main
      id="main-content"
      className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:py-16"
    >
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl">Exam Player</h1>
        <p className="max-w-prose text-muted-foreground">
          Exams open here. There are three ways in, and your institution tells you which one to use.
        </p>
      </div>
      <ul className="grid gap-4 md:grid-cols-3">
        {ways.map(({ icon: Icon, title, text }) => (
          <li key={title}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Icon className="size-4 text-primary" aria-hidden="true" />
                  {title}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{text}</CardContent>
            </Card>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">
        The sign-in screens for slips and links are built in frontend stage F5.
      </p>
    </main>
  );
}
