// The sample emails. Each one takes a different way in, so that the visitor sees more than one style.
import { sectorName } from './sectors.js';

const from = (company) => `\n\nRegards,\n{your name}\n${company}`;
const hello = (person) => `Hello ${person.first || '{first name}'},`;

const WAYS = [
  { name: 'A direct question', subject: ({ to }) => `A question for ${to.name}`,
    body: ({ to, us, offer }) => `Who looks after ${offer} at ${to.name}?\n\nI am asking because this is what we do at ${us}. If it is something you are looking at this year, I can share how we would approach it for ${to.name}.\n\nWould a 15-minute call next week suit you?` },
  { name: 'Their industry', subject: ({ to }) => `An idea for ${to.name}`,
    body: ({ to, us, offer }) => `I have one idea to share with ${to.name}.\n\n${us} works on ${offer}. For a company in ${sectorName(to.sector).toLowerCase()}, I would start with one small project and measure it before doing more.\n\nShall I send you a one-page outline? You can decide after reading it.` },
  { name: 'A free first step', subject: ({ offer }) => `A free first look: ${offer.split(/, | and /)[0]}`,
    body: ({ to, us, offer }) => `We would like to take a free first look at how ${to.name} handles ${offer}, and send you three things we would improve.\n\nThere is nothing to prepare and no obligation. ${us} does this so that you can judge our work before we talk.\n\nShould I go ahead?` },
  { name: 'Short and simple', subject: ({ us, to }) => `${us} and ${to.name}`,
    body: ({ to, us, offer }) => `I will keep this short. ${us} helps companies with ${offer}.\n\nIs this useful for ${to.name} now, later, or not at all? A one-word reply is enough, and I will act on it.` },
];
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export function emailsFor({ us, offer, people }) {
  return people.map((person, i) => {
    const way = WAYS[i % WAYS.length];
    const words = { us, offer, to: person.company };
    return { to: person, style: way.name, subject: capital(way.subject(words)), body: `${hello(person)}\n\n${way.body(words)}${from(us)}` };
  });
}

// What follows when nobody answers.
export const followUps = ({ us, offer }) => [
  { day: 'Day 4', text: `I wrote to you earlier this week about ${offer}. Is there someone else at your company I should speak to?` },
  { day: 'Day 9', text: `This is my last note. If you need help with ${offer} later, just reply to this email and ${us} will help.` },
];
