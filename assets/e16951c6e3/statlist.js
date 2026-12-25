// Every stat the tracker knows, and the rule that decides whether a raw event counts.
// Distances are in StatsBomb pitch units: the pitch is 120 long and 80 wide, attacking left to right.
const GOAL = [120, 40];
const type = (e) => e.type.name;
const toGoal = ([x, y]) => Math.hypot(GOAL[0] - x, GOAL[1] - y);
const inBox = ([x, y]) => x >= 102 && y >= 18 && y <= 62;
const isPass = (e) => type(e) === 'Pass';
const completed = (e) => isPass(e) && !e.pass.outcome;
const isShot = (e) => type(e) === 'Shot' && e.period <= 4; // leaves out penalty shoot-outs
const isTackle = (e) => type(e) === 'Duel' && e.duel.type.name === 'Tackle';
const WON = new Set(['Won', 'Success', 'Success In Play', 'Success Out']);

export const STATS = [
  { key: 'touches', label: 'Touches', group: 'On the ball', help: 'Each separate spell on the ball counts once.' }, // counted in build_match.mjs
  {
    key: 'passes',
    label: 'Passes completed',
    group: 'Passing',
    help: 'Passes that reached a teammate.',
    test: completed,
  },
  {
    key: 'passes_attempted',
    label: 'Passes attempted',
    group: 'Passing',
    help: 'All passes, including set pieces and throw-ins.',
    test: isPass,
  },
  {
    key: 'progressive_passes',
    label: 'Progressive passes',
    group: 'Passing',
    help: 'Completed passes ending at least 25% closer to goal.',
    test: (e) => completed(e) && toGoal(e.pass.end_location) <= 0.75 * toGoal(e.location),
  },
  {
    key: 'passes_into_box',
    label: 'Passes into the box',
    group: 'Passing',
    help: 'Completed passes from outside the penalty area to inside it.',
    test: (e) => completed(e) && !inBox(e.location) && inBox(e.pass.end_location),
  },
  {
    key: 'chances_created',
    label: 'Chances created',
    group: 'Passing',
    help: 'Passes that led directly to a shot or goal.',
    test: (e) => isPass(e) && !!(e.pass.shot_assist || e.pass.goal_assist),
  },
  {
    key: 'assists',
    label: 'Assists',
    group: 'Passing',
    help: 'Passes that led directly to a goal.',
    test: (e) => isPass(e) && !!e.pass.goal_assist,
  },
  {
    key: 'corners',
    label: 'Corners taken',
    group: 'Passing',
    help: 'Corner kicks taken.',
    test: (e) => isPass(e) && e.pass.type?.name === 'Corner',
  },
  {
    key: 'carries',
    label: 'Carries',
    group: 'On the ball',
    help: 'Runs with the ball of at least 5 yards.',
    test: (e) =>
      type(e) === 'Carry' &&
      Math.hypot(e.carry.end_location[0] - e.location[0], e.carry.end_location[1] - e.location[1]) >= 5,
  },
  {
    key: 'dribbles',
    label: 'Dribbles completed',
    group: 'On the ball',
    help: 'Times the player beat an opponent.',
    test: (e) => type(e) === 'Dribble' && e.dribble.outcome.name === 'Complete',
  },
  {
    key: 'dribbles_attempted',
    label: 'Dribbles attempted',
    group: 'On the ball',
    help: 'Times the player tried to beat an opponent.',
    test: (e) => type(e) === 'Dribble',
  },
  {
    key: 'possession_lost',
    label: 'Lost the ball',
    group: 'On the ball',
    help: 'Bad touches plus times tackled off the ball. Failed passes are not included.',
    test: (e) => ['Miscontrol', 'Dispossessed'].includes(type(e)),
  },
  {
    key: 'fouls_won',
    label: 'Fouls won',
    group: 'On the ball',
    help: 'Times the player was fouled.',
    test: (e) => type(e) === 'Foul Won',
  },
  { key: 'shots', label: 'Shots', group: 'Shooting', help: 'All shots.', test: isShot },
  {
    key: 'shots_on_target',
    label: 'Shots on target',
    group: 'Shooting',
    help: 'Goals plus shots the goalkeeper had to save.',
    test: (e) => isShot(e) && /^(Goal|Saved|Saved to Post)$/i.test(e.shot.outcome.name),
  },
  {
    key: 'goals',
    label: 'Goals',
    group: 'Shooting',
    help: 'Goals scored. Own goals are not included.',
    test: (e) => isShot(e) && e.shot.outcome.name === 'Goal',
  },
  {
    key: 'xg',
    label: 'Expected goals',
    group: 'Shooting',
    decimals: 2,
    help: 'How many goals the shots taken would usually produce.',
    test: isShot,
    value: (e) => e.shot.statsbomb_xg,
  },
  {
    key: 'pressures',
    label: 'Pressures',
    group: 'Defending',
    help: 'Times the player closed down an opponent.',
    test: (e) => type(e) === 'Pressure',
  },
  { key: 'tackles', label: 'Tackles attempted', group: 'Defending', help: 'All tackles, won or lost.', test: isTackle },
  {
    key: 'tackles_won',
    label: 'Tackles won',
    group: 'Defending',
    help: 'Tackles that took the ball away.',
    test: (e) => isTackle(e) && WON.has(e.duel.outcome?.name),
  },
  {
    key: 'interceptions',
    label: 'Interceptions',
    group: 'Defending',
    help: 'Opponent passes successfully cut out.',
    test: (e) => type(e) === 'Interception' && WON.has(e.interception.outcome?.name),
  },
  {
    key: 'recoveries',
    label: 'Ball recoveries',
    group: 'Defending',
    help: 'Loose balls picked up.',
    test: (e) => type(e) === 'Ball Recovery' && !e.ball_recovery?.recovery_failure,
  },
  {
    key: 'clearances',
    label: 'Clearances',
    group: 'Defending',
    help: 'Balls cleared away from danger.',
    test: (e) => type(e) === 'Clearance',
  },
  {
    key: 'blocks',
    label: 'Blocks',
    group: 'Defending',
    help: 'Passes and shots blocked.',
    test: (e) => type(e) === 'Block',
  },
  {
    key: 'aerials_won',
    label: 'Headers won',
    group: 'Defending',
    help: 'Contested high balls won.',
    test: (e) => ['pass', 'clearance', 'shot', 'miscontrol'].some((k) => e[k]?.aerial_won),
  },
  {
    key: 'fouls',
    label: 'Fouls committed',
    group: 'Defending',
    help: 'Fouls given away.',
    test: (e) => type(e) === 'Foul Committed',
  },
];
