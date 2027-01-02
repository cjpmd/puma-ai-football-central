// The Origin Sports privacy policy, shown on the website at /privacy and inside the phone app.
// One copy, so the two never disagree.

export interface PolicySection {
  heading: string;
  paragraphs: string[];
}

export const PRIVACY_POLICY_UPDATED = "27 December 2026";

export const PRIVACY_POLICY: PolicySection[] = [
  {
    heading: "What this covers",
    paragraphs: [
      "Origin Sports is a team management service for football clubs, teams and academies. This policy covers the Origin Sports website and the Origin Sports app for iPhone and Android.",
      "Your club or team decides who is added to it and what is recorded about its players. To ask about your data, speak to the staff of your team or club, who can pass your request to Origin Sports.",
    ],
  },
  {
    heading: "What we hold about you",
    paragraphs: [
      "Your account: your name, email address, phone number if you give one, profile photo if you add one, and your password, which is stored in a protected form we cannot read.",
      "Your place in the club: the teams and clubs you belong to, your role there, and the players linked to your account.",
      "Players: name, date of birth, squad number, photo, kit sizes, positions, attributes and objectives, match and training records, availability replies, and comments from coaches. Where a parent or member of staff enters them, also medical conditions and treatment notes, injury records, and fitness, training load and growth measurements. Video clips of matches and training can be linked to a player.",
      "Video links and tracker numbers, where a club has switched them on: links to film kept on a service the club uses, such as Veo or Hudl, and the totals from a tracker for a session, such as distance and sprints. Staff add those from a file, or a club can connect its own PlayerData account. Then we also hold the names PlayerData has for the club's players, until the club disconnects it. Where a club also uses heat maps, and the family has said yes to them separately, we work out how long a player spent in each part of the pitch during a match, and how far apart two players were on average. We read their positions from PlayerData to do that and don't keep them, and we hold nothing about where anyone was off the pitch. We don't hold heart rate or sleep from trackers. Each needs permission: from a parent or carer who has asked the child if the player is under 18, or from the player if they are an adult. It can be taken back at any time in Video and numbers, and saying no to trackers deletes that player's numbers. A link is removed after the season unless staff choose to keep it for longer, and numbers are kept for this season and the last.",
      "Staff: coaching badges, certifications and the status of safeguarding checks.",
      "Events: availability replies, team selections, match events and scores.",
      "Your phone: when you turn notifications on, a notification address for your device and whether it is an iPhone or Android phone.",
    ],
  },
  {
    heading: "How we use it",
    paragraphs: [
      "To run your team: showing fixtures and training, collecting availability, picking squads, recording matches and tracking player development.",
      "To tell you about events: invitations, availability requests and reminders, by notification or email.",
      "To keep the service secure and working: sign-in, audit records of sensitive changes, and reports of errors.",
      "We do not sell your data and we do not use it for advertising.",
    ],
  },
  {
    heading: "Who can see it",
    paragraphs: [
      "Staff of your team and administrators of your club can see the players, parents and staff of that team. Parents and players see their own details and those of the players linked to their account.",
      "Medical information is shown to team staff and to the accounts linked to that player.",
      "A team can hide match scores from parents and players.",
    ],
  },
  {
    heading: "Services we rely on",
    paragraphs: [
      "Supabase stores the database, the accounts and uploaded photos. Wasabi stores training and match video.",
      "Google Maps and Mapbox look up addresses and draw maps for event locations. OpenWeather provides the forecast for an event's location.",
      "Apple and Google deliver notifications to phones. Browser notification services deliver them to the website.",
      "The AI features that suggest teams and training plans send the relevant squad or session details to an AI provider through Lovable to produce the suggestion.",
      "Sentry receives error reports from the website when error tracking is switched on. Text on the page is masked in those reports.",
      "The website loads its typeface from Google Fonts.",
    ],
  },
  {
    heading: "Website visit statistics",
    paragraphs: [
      "The website uses Lovable's visitor analytics. It uses no cookies, stores nothing on your device, doesn't keep IP addresses and doesn't identify visitors. Lovable collects this data for us. Lovable's privacy policy (https://lovable.dev/privacy) explains how it handles it.",
      "It records the pages visited, where visitors came from, their country, browser, operating system and device type, how long they stay, how fast pages load, errors, and which buttons and links are clicked. Detailed data is kept for 90 days and daily summaries for a year.",
      "We record clicks and other actions for every visitor, unless your browser sends a Global Privacy Control signal. We count basic visit statistics for every visitor: pages visited, time on page, page speed and errors. This uses no cookies and doesn't identify you.",
      "Our hosting provider sets one strictly necessary cookie. It makes sure every page you load comes from the same version of the site. It holds no information about you and expires within 7 days.",
    ],
  },
  {
    heading: "What is kept on your device",
    paragraphs: [
      "The phone app keeps you signed in using the phone's secure storage, keeps a copy of your team's fixtures so they open at once, and schedules fixture reminders on the phone itself.",
      "The website keeps you signed in and keeps a copy of recent club data in your browser's storage so pages open quickly and work with a poor connection.",
    ],
  },
  {
    heading: "Children",
    paragraphs: [
      "Many players are children. A child's record is created by their team's staff, and a parent or guardian links their own account to it. Children's details are shown only to their team's staff, their club's administrators and the accounts linked to them.",
    ],
  },
  {
    heading: "Deleting your account",
    paragraphs: [
      "You can delete your account on the website, at /delete-account, or in the phone app: open Me, then Delete account. This removes your sign-in, your profile, your team and club memberships, your links to players, your own availability replies as staff and your notification settings.",
      "Records that belong to the club stay with the club: players, events, match records and the replies saved for a player. They no longer name you.",
      "To have a player's record removed, ask the staff of that player's team.",
    ],
  },
  {
    heading: "Your rights and changes to this policy",
    paragraphs: [
      "Depending on where you live, you can ask to see, correct, export or delete the data held about you, and to object to how it is used. Ask the staff of your team or club.",
      "When this policy changes, the new version appears here with its date.",
    ],
  },
];
