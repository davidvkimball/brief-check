// A sample brief in Confluence storage format. Judges and the README use it:
// "Create a sample brief" writes it to a new page so the app has something to read.
// It is deliberately unfinished (vague audience, no budget, goal without a number)
// so the first check shows what the app catches.

export const SAMPLE_TITLE = 'Spring tune-up promo brief';

export function sampleBrief(launch: string): string {
  return [
    '<p>Campaign brief for the spring bike tune-up promotion at Harbor Cycle Works.</p>',
    '<h2>Goal</h2><p>Fill the service calendar in the slow weeks before summer.</p>',
    '<h2>Audience</h2><p>Everyone</p>',
    '<h2>Key message</h2><p>Book a spring tune-up in the first two weeks and get a free chain clean and safety check.</p>',
    '<h2>Channels</h2><ul><li>Email to past service customers</li><li>Instagram and Facebook posts</li><li>Flyers at the counter and the coffee shop next door</li></ul>',
    `<table><tbody><tr><th>Launch date</th><td><time datetime="${launch}" /></td></tr><tr><th>Owner</th><td>Maya Ortiz</td></tr><tr><th>Budget</th><td>TBD</td></tr></tbody></table>`,
    '<h2>Success metric</h2><p>Tune-up bookings from the promo code.</p>',
  ].join('');
}
