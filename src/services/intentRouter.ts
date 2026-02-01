/**
 * Intent Router
 * 
 * Detects user intent from message and routes to appropriate workflow.
 */

export type Intent = 'cancel' | 'pricing' | 'yes_confirm' | 'no_confirm' | 'general';

// Keywords for intent detection (lowercase)
const CANCEL_KEYWORDS = [
  'cancel subscription', 'cancel', 'refund', 'stop billing',
  'unsubscribe', 'end subscription', 'stop subscription',
  'cancel my', 'want to cancel', 'how do i cancel',
  '__action_cancel__'
];

const PRICING_KEYWORDS = [
  'view pricing', 'pricing', 'cost', 'price', 'how much',
  'what does it cost', 'subscription cost', 'monthly price',
  'what is the price', 'membership cost',
  '__action_pricing__'
];

const YES_KEYWORDS = [
  'yes', 'yep', 'yeah', 'yup', 'worked', 'done', 'it worked',
  'that worked', 'perfect', 'thanks', 'thank you', 'got it',
  'all good', 'good', 'ok', 'okay', 'great', 'awesome'
];

const NO_KEYWORDS = [
  'no', 'nope', 'nah', 'didn\'t work', 'not working', 'doesn\'t work',
  'still not', 'didn\'t help', 'not helpful', 'failed', 'can\'t',
  'cannot', 'unable', 'next', 'try something else'
];

export function detectIntent(message: string): Intent {
  const lower = message.toLowerCase().trim();
  
  // Check for action triggers first (button clicks)
  if (lower === '__action_cancel__') return 'cancel';
  if (lower === '__action_pricing__') return 'pricing';
  
  // Check for yes/no confirmations (short responses)
  if (lower.length < 50) {
    for (const kw of YES_KEYWORDS) {
      if (lower === kw || lower.startsWith(kw + ' ') || lower.endsWith(' ' + kw)) {
        return 'yes_confirm';
      }
    }
    for (const kw of NO_KEYWORDS) {
      if (lower === kw || lower.startsWith(kw + ' ') || lower.endsWith(' ' + kw) || lower.includes(kw)) {
        return 'no_confirm';
      }
    }
  }
  
  // Check for cancel intent
  for (const kw of CANCEL_KEYWORDS) {
    if (lower.includes(kw)) {
      return 'cancel';
    }
  }
  
  // Check for pricing intent
  for (const kw of PRICING_KEYWORDS) {
    if (lower.includes(kw)) {
      return 'pricing';
    }
  }
  
  return 'general';
}
