/**
 * Canned Flow Responses
 * 
 * Exact responses for cancel and pricing workflows.
 * These bypass OpenAI to ensure consistent, accurate info.
 */

// Cancel flow steps (1-4)
// Plain text format - widget handles linkification
export const CANCEL_STEPS: Record<number, string> = {
  1: `Need help canceling? Call +1 (833) 402-7530 for quick and easy 1-on-1 help.

Did that work for you?`,

  2: `If the phone number didn't work, message us on WhatsApp instead. Make sure you have WhatsApp downloaded.

WhatsApp: +1 (833) 545-7515

Did that work for you?`,

  3: `To cancel the subscription yourself, watch this short guide:

https://youtube.com/shorts/a46DKNsARDY?si=IO2irpHpZfkeNNvU

Or follow these steps manually:

1. Go to TradersUtopia.com and sign in
2. Click Dashboard (top-left menu)
3. Scroll down to Account Management
4. Open the Subscription tab
5. Click "Manage Subscription"
6. Click "Cancel Subscription"
7. Choose a reason if prompted (optional)

Did that work for you?`,

  4: `If the steps above didn't work, please email us directly:

shehrozeps9721@gmail.com

Include in your email:
- Your full name
- The email(s) you may have used to sign up

If you're not sure which email you used, include any emails you might have used and we'll check for you.

Reply here once you've sent the email (or tell me what part failed).`,
};

export const CANCEL_SUCCESS = `Great! Your cancellation request is being handled. Is there anything else I can help you with?`;

export const CANCEL_FINAL = `I've shared all the cancellation options we have.

If you're still having trouble, email shehrozeps9721@gmail.com with your full name and any email(s) you may have used to sign up. If you're unsure which email, just list the possibilities and we'll check.

Our team monitors that inbox closely and will help you out.

Is there anything else I can help you with?`;

// Pricing flow
export const PRICING_RESPONSE = `You can view our current pricing here:

https://tradersutopia.com/pricing

Current offer: $149.99/month (Save $50 — next price increase is $199/month). Cancel anytime.

Were you able to view the pricing page?`;

export const PRICING_SUCCESS = `Great! Let me know if you have any questions about the pricing or what's included.`;

// Out of scope response
export const OUT_OF_SCOPE_RESPONSE = `I can only help with TradersUtopia questions.

I can help you with:
- Cancel your subscription
- View pricing
- What's included in the membership
- Platform features & schedule
- Track record & results
- Sign in / Sign up help

What would you like to know?`;

// Flow end / general help
export const GENERAL_HELP = `I'm the TradersUtopia Assistant. I can help you with:

Cancel Subscription — Get help canceling your membership
View Pricing — See current pricing and offers

Or ask me about:
- What's included in the membership
- Live class schedule
- Platform features
- Track record

How can I help you today?`;

// Welcome message shown when chat first opens
export const WELCOME_MESSAGE = `Welcome to TradersUtopia Support!

I can help you with:
- Cancel your subscription
- View pricing
- What's included in the membership
- Platform features & schedule
- Track record & results
- Sign in / Sign up help

Use the buttons below or just type your question!`;
