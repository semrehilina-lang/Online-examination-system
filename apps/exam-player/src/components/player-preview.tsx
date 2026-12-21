'use client';

import { Button, RadioGroup, RadioGroupItem, Label, type TextSize } from '@oes/ui';
import { ExamShell, QuestionText } from '@oes/ui/shells';
import * as React from 'react';

const options = ['8', '12', '16', '24'];

/**
 * Exam Player layout preview for the design-system page (development only). The timer runs
 * locally here; in the real player it is synced to the server deadline (F5).
 */
export function PlayerPreview({ startMs }: { startMs: number }) {
  const [textSize, setTextSize] = React.useState<TextSize>(18);
  const [remaining, setRemaining] = React.useState(startMs);
  const [answer, setAnswer] = React.useState<string>('');
  React.useEffect(() => {
    const id = window.setInterval(() => setRemaining((ms) => Math.max(0, ms - 1000)), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <ExamShell
      examTitle="Form 3 Mathematics · Mid-term"
      remainingMs={remaining}
      connection="online"
      save="saved"
      textSize={textSize}
      onTextSizeChange={setTextSize}
    >
      <div className="flex flex-col gap-6">
        <p className="text-sm text-muted-foreground">Question 3 of 20 · 2 marks</p>
        <QuestionText>
          A rectangle has a perimeter of 40 cm and a length of 12 cm. What is its width, in
          centimetres?
        </QuestionText>
        <RadioGroup value={answer} onValueChange={setAnswer} aria-label="Answer options">
          {options.map((option, index) => {
            const id = `preview-option-${index}`;
            return (
              <div
                key={option}
                className="flex min-h-11 items-center gap-3 rounded-control border border-border bg-surface px-4"
              >
                <RadioGroupItem value={option} id={id} />
                <Label htmlFor={id} className="flex-1 py-3 text-[length:var(--question-font-size)]">
                  {option}
                </Label>
              </div>
            );
          })}
        </RadioGroup>
        <div className="flex justify-between gap-3">
          <Button variant="secondary" size="lg">
            Previous
          </Button>
          <Button size="lg">Next</Button>
        </div>
      </div>
    </ExamShell>
  );
}
