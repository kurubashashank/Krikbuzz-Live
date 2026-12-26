import { env } from '../config/env';
import { getOrCreateAppSettings } from '../models/AppSettings';
import { Ball, IBall } from '../models/Ball';
import { Match } from '../models/Match';
import { MatchHistory } from '../models/MatchHistory';
import { FRANCHISE_ROSTERS } from './teamRosters';
import { logger } from '../utils/logger';
import { deterministicBallCommentary, generateBallCommentary } from './aiService';
import {
  DeliveryInput,
  formatBallLabel,
  formatOvers,
  generateRandomDelivery,
  isLegalDelivery,
  shouldRotateStrikeOnDelivery,
} from './cricketEngine';
import { buildFreshMatchState } from './matchSeed';
import { scoreCompletedOver } from './predictionService';
import { sendWicketPushNotifications } from './pushService';
import { WsBallPayload, wsManager } from './wsManager';

class SimulatorService {
  private timer: NodeJS.Timeout | null = null;
  private tickingMatches = new Set<string>();
  private started = false;
  private intervalMs = Math.max(1000, env.SIMULATOR_INTERVAL_MS);

  public start(): void {
    if (this.started) return;
    this.started = true;

    this.timer = setInterval(() => {
      void this.tickAllLiveMatches();
    }, this.intervalMs);

    logger.info('Automatic ball simulator started', { intervalMs: this.intervalMs });
  }

  public getIntervalMs(): number {
    return this.intervalMs;
  }

  public setIntervalMs(newMs: number): void {
    const clamped = Math.min(30000, Math.max(1000, Math.round(newMs)));
    this.intervalMs = clamped;
    if (this.started) {
      if (this.timer) clearInterval(this.timer);
      this.timer = setInterval(() => {
        void this.tickAllLiveMatches();
      }, this.intervalMs);
      logger.info('Simulator interval updated', { intervalMs: this.intervalMs });
    }
  }

  private async tickAllLiveMatches(): Promise<void> {
    try {
      const matches = await Match.find({ isDeleted: { $ne: true }, status: { $in: ['live', 'innings_break', 'completed'] } }, { matchId: 1 }).lean();
      await Promise.all(matches.map((m) => this.tick(m.matchId)));
    } catch (err) {
      logger.error('tickAllLiveMatches error', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.started = false;
    logger.info('Automatic ball simulator stopped');
  }

  public isRunning(): boolean {
    return this.started;
  }

  public async tick(matchId = 'demo', forcedDelivery?: DeliveryInput): Promise<IBall | null> {
    if (this.tickingMatches.has(matchId)) return null;
    this.tickingMatches.add(matchId);

    try {
      const match = await Match.findOne({ matchId });
      if (!match) return null;
      if (match.simulatorPaused && !forcedDelivery) return null;

      // Enforce format over limits (T20 must never exceed 20 overs / 120 legal balls)
      const effectiveMaxOvers = match.format === 'T20' ? 20 : match.totalOvers;
      if (match.totalOvers !== effectiveMaxOvers) {
        match.totalOvers = effectiveMaxOvers;
      }
      const preMaxBalls = effectiveMaxOvers * 6;
      const preMaxInnings = match.maxInnings || 2;
      if (
        match.status === 'live' &&
        (match.legalBalls >= preMaxBalls ||
          match.currentWickets >= 10 ||
          (match.innings >= preMaxInnings &&
            match.target !== null &&
            match.target > 0 &&
            match.currentScore >= match.target))
      ) {
        if (match.legalBalls > preMaxBalls) {
          match.legalBalls = preMaxBalls;
          match.currentOver = effectiveMaxOvers;
        }
        if (match.innings < preMaxInnings) {
          const batTeam = match.teams[match.battingTeamIndex];
          if (match.innings === preMaxInnings - 1) {
            match.target = match.currentScore + 1;
          }
          if (match.innings === 1) {
            match.innings1Summary = {
              teamName: batTeam.name,
              shortName: batTeam.shortName,
              score: match.currentScore,
              wickets: match.currentWickets,
              overs: formatOvers(match.legalBalls),
              legalBalls: match.legalBalls,
              extras: { ...match.extras },
              batsmanStats: match.batsmanStats.map((b) => ({ ...b })),
              bowlerStats: match.bowlerStats.map((b) => ({ ...b })),
              fallOfWickets: match.fallOfWickets.map((f) => ({ ...f })),
            };
          }
          match.status = 'innings_break';
        } else {
          const target = match.target ?? 0;
          if (target > 0 && match.currentScore >= target) {
            const chasingTeam = match.teams[match.battingTeamIndex];
            match.resultText = `${chasingTeam.name} won by ${10 - match.currentWickets} wicket(s)`;
          } else if (target > 0 && match.currentScore === target - 1) {
            match.resultText = 'Match Tied';
          } else if (target > 0) {
            const defendingTeam = match.teams[match.bowlingTeamIndex];
            match.resultText = `${defendingTeam.name} won by ${target - 1 - match.currentScore} run(s)`;
          }
          match.status = 'completed';
        }
        await match.save();

      if (match.status === 'innings_break') {
        wsManager.broadcastGlobal({
          type: 'match_alert',
          subType: 'innings_break',
          matchId,
          title: match.title,
          message: `Innings Break: ${match.title} — Target ${match.target ?? match.currentScore + 1}`,
        });
      } else if (match.status === 'completed' && match.resultText) {
        wsManager.broadcastGlobal({
          type: 'match_alert',
          subType: 'match_result',
          matchId,
          title: match.title,
          message: `Result: ${match.resultText}`,
        });
      }
        wsManager.broadcastEvent(matchId, { type: 'match_update', data: match.toObject() });
        wsManager.broadcastGlobal({
          type: 'match_alert',
          subType: 'match_start',
          matchId,
          title: match.title,
          message: `${match.title} — Innings ${match.innings} underway!`,
        });
        return null;
      }

      // Handle match completed -> start a fresh cycle automatically preserving format & teams
      if (match.status === 'completed') {
        const fresh = buildFreshMatchState(matchId, match.lastSeq, match.cycleNumber + 1, {
          format: match.format,
          matchCategory: match.matchCategory,
          totalOvers: match.totalOvers,
          maxInnings: match.maxInnings,
          venue: match.venue,
          day: match.day,
          session: match.session,
          team1Key: match.teams[0]?.shortName,
          team2Key: match.teams[1]?.shortName,
        });
        await Match.updateOne({ matchId }, { $set: fresh });
        await Ball.deleteMany({ matchId }); // Keep match clean per cycle while preserving lastSeq
        wsManager.broadcastEvent(matchId, { type: 'match_reset', cycleNumber: match.cycleNumber + 1 });
        wsManager.broadcastGlobal({
          type: 'match_alert',
          subType: 'match_start',
          matchId,
          title: fresh.title,
          message: `${fresh.title} — New match cycle starting!`,
        });
        return null;
      }

      // Handle innings break -> start next innings
      if (match.status === 'innings_break') {
        const newBattingIndex = match.battingTeamIndex === 0 ? 1 : 0;
        const newBowlingIndex = match.bowlingTeamIndex === 0 ? 1 : 0;
        const batTeam = match.teams[newBattingIndex];
        const bowlTeam = match.teams[newBowlingIndex];

        match.innings = match.innings + 1;
        match.battingTeamIndex = newBattingIndex;
        match.bowlingTeamIndex = newBowlingIndex;
        match.status = 'live';
        match.currentScore = 0;
        match.currentWickets = 0;
        match.legalBalls = 0;
        match.currentOver = 0;
        match.extras = { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 };
        match.striker = batTeam.players[0];
        match.nonStriker = batTeam.players[1];
        match.bowler = bowlTeam.bowlingOrder[0];
        match.nextBatsmanIndex = 2;
        match.nextBowlerIndex = 1;
        match.partnership = {
          runs: 0,
          balls: 0,
          batsman1: batTeam.players[0],
          batsman2: batTeam.players[1],
        };
        match.batsmanStats = [
          { name: batTeam.players[0], runs: 0, balls: 0, fours: 0, sixes: 0, out: false },
          { name: batTeam.players[1], runs: 0, balls: 0, fours: 0, sixes: 0, out: false },
        ];
        match.bowlerStats = [{ name: bowlTeam.bowlingOrder[0], legalBalls: 0, runs: 0, wickets: 0 }];
        match.fallOfWickets = [];
        match.recentBalls = [];
        await match.save();

        wsManager.broadcastEvent(matchId, { type: 'match_update', data: match.toObject() });
        wsManager.broadcastGlobal({
          type: 'match_alert',
          subType: 'match_start',
          matchId,
          title: match.title,
          message: `${match.title} — Innings ${match.innings} underway!`,
        });
        return null;
      }

      // Atomically allocate next unique sequence number
      const seqDoc = await Match.findOneAndUpdate(
        { matchId },
        { $inc: { lastSeq: 1 } },
        { new: true }
      );
      if (!seqDoc) return null;
      const seq = seqDoc.lastSeq;
      match.lastSeq = seq;

      const delivery = forcedDelivery || generateRandomDelivery(match.innings, match.currentWickets);
      const legal = isLegalDelivery(delivery.extraType);
      const totalBallRuns = delivery.batRuns + delivery.extras;

      const overNumber = Math.floor(match.legalBalls / 6);
      const ballNumber = (match.legalBalls % 6) + 1;

      const currentBatsman = match.striker;
      const currentBowler = match.bowler;

      const initialCommentary = deterministicBallCommentary({
        innings: match.innings,
        over: overNumber,
        ball: ballNumber,
        runs: totalBallRuns,
        batRuns: delivery.batRuns,
        extras: delivery.extras,
        extraType: delivery.extraType,
        wicket: delivery.wicket,
        wicketType: delivery.wicketType,
        batsman: currentBatsman,
        bowler: currentBowler,
      });

      const ballDoc = await Ball.create({
        matchId,
        innings: match.innings,
        seq,
        over: overNumber,
        ball: ballNumber,
        isLegal: legal,
        runs: totalBallRuns,
        batRuns: delivery.batRuns,
        extras: delivery.extras,
        extraType: delivery.extraType,
        wicket: delivery.wicket,
        wicketType: delivery.wicketType,
        batsman: currentBatsman,
        bowler: currentBowler,
        commentary: initialCommentary,
        timestamp: new Date(),
      });

      // Update match scoreboard state
      match.currentScore += totalBallRuns;
      if (legal) {
        match.legalBalls += 1;
      }

      // Extras accounting
      if (delivery.extraType === 'wide') match.extras.wides += delivery.extras;
      if (delivery.extraType === 'no_ball') match.extras.noBalls += delivery.extras;
      if (delivery.extraType === 'bye') match.extras.byes += delivery.extras;
      if (delivery.extraType === 'leg_bye') match.extras.legByes += delivery.extras;
      match.extras.total += delivery.extras;

      // Batsman stats (wides don't count as balls faced)
      let batStat = match.batsmanStats.find((b) => b.name === currentBatsman);
      if (!batStat) {
        batStat = { name: currentBatsman, runs: 0, balls: 0, fours: 0, sixes: 0, out: false };
        match.batsmanStats.push(batStat);
      }
      if (delivery.extraType !== 'wide') {
        batStat.balls += 1;
      }
      batStat.runs += delivery.batRuns;
      if (delivery.batRuns === 4) batStat.fours += 1;
      if (delivery.batRuns === 6) batStat.sixes += 1;

      // Bowler stats (byes/leg-byes don't count against bowler runs)
      let bowlStat = match.bowlerStats.find((b) => b.name === currentBowler);
      if (!bowlStat) {
        bowlStat = { name: currentBowler, legalBalls: 0, runs: 0, wickets: 0 };
        match.bowlerStats.push(bowlStat);
      }
      if (legal) bowlStat.legalBalls += 1;
      if (delivery.extraType !== 'bye' && delivery.extraType !== 'leg_bye') {
        bowlStat.runs += totalBallRuns;
      }

      // Partnership
      match.partnership.runs += totalBallRuns;
      if (delivery.extraType !== 'wide') {
        match.partnership.balls += 1;
      }

      // Recent balls (keep last 12)
      match.recentBalls.push({
        seq,
        over: overNumber,
        ball: ballNumber,
        runs: totalBallRuns,
        wicket: delivery.wicket,
        extraType: delivery.extraType,
        label: formatBallLabel({
          runs: totalBallRuns,
          batRuns: delivery.batRuns,
          extras: delivery.extras,
          extraType: delivery.extraType,
          wicket: delivery.wicket,
        }),
      });
      if (match.recentBalls.length > 12) {
        match.recentBalls = match.recentBalls.slice(-12);
      }

      // Wicket handling
      if (delivery.wicket) {
        match.currentWickets += 1;
        batStat.out = true;
        batStat.dismissalText = `${delivery.wicketType || 'out'} b ${currentBowler}`;
        if (delivery.wicketType !== 'run_out') {
          bowlStat.wickets += 1;
        }
        match.fallOfWickets.push({
          wicketNumber: match.currentWickets,
          runs: match.currentScore,
          overs: formatOvers(match.legalBalls),
          batsman: currentBatsman,
          bowler: currentBowler,
          wicketType: delivery.wicketType || 'out',
        });

        const battingTeam = match.teams[match.battingTeamIndex];
        if (match.currentWickets < 10 && match.nextBatsmanIndex < battingTeam.players.length) {
          const incoming = battingTeam.players[match.nextBatsmanIndex];
          match.nextBatsmanIndex += 1;
          match.striker = incoming;
          match.batsmanStats.push({
            name: incoming,
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            out: false,
          });
          match.partnership = {
            runs: 0,
            balls: 0,
            batsman1: incoming,
            batsman2: match.nonStriker,
          };
        }
      } else if (shouldRotateStrikeOnDelivery(delivery)) {
        const temp = match.striker;
        match.striker = match.nonStriker;
        match.nonStriker = temp;
      }

      // Over completion check
      const prevOver = match.currentOver;
      match.currentOver = Math.floor(match.legalBalls / 6);
      const overJustCompleted = legal && match.legalBalls > 0 && match.legalBalls % 6 === 0;

      if (overJustCompleted) {
        // Rotate strike at end of over
        const temp = match.striker;
        match.striker = match.nonStriker;
        match.nonStriker = temp;

        // Rotate bowler
        const bowlingTeam = match.teams[match.bowlingTeamIndex];
        const nextBowler =
          bowlingTeam.bowlingOrder[match.nextBowlerIndex % bowlingTeam.bowlingOrder.length];
        match.nextBowlerIndex += 1;
        match.bowler = nextBowler;
        if (!match.bowlerStats.find((b) => b.name === nextBowler)) {
          match.bowlerStats.push({ name: nextBowler, legalBalls: 0, runs: 0, wickets: 0 });
        }
      }

      // Innings / Match completion check
      const maxBalls = match.totalOvers * 6;
      const allOut = match.currentWickets >= 10;
      const oversDone = match.legalBalls >= maxBalls;
      const maxInnings = match.maxInnings || 2;

      if (match.innings < maxInnings && (allOut || oversDone)) {
        const batTeam = match.teams[match.battingTeamIndex];
        if (match.innings === maxInnings - 1) {
          match.target = match.currentScore + 1;
        }
        if (match.innings === 1) {
          match.innings1Summary = {
            teamName: batTeam.name,
            shortName: batTeam.shortName,
            score: match.currentScore,
            wickets: match.currentWickets,
            overs: formatOvers(match.legalBalls),
            legalBalls: match.legalBalls,
            extras: { ...match.extras },
            batsmanStats: match.batsmanStats.map((b) => ({ ...b })),
            bowlerStats: match.bowlerStats.map((b) => ({ ...b })),
            fallOfWickets: match.fallOfWickets.map((f) => ({ ...f })),
          };
        }
        match.status = 'innings_break';
      } else if (match.innings >= maxInnings) {
        const target = match.target ?? 0;
        if (match.currentScore >= target) {
          const chasingTeam = match.teams[match.battingTeamIndex];
          match.status = 'completed';
          match.resultText = `${chasingTeam.name} won by ${10 - match.currentWickets} wicket(s)`;
        } else if (allOut || oversDone) {
          const defendingTeam = match.teams[match.bowlingTeamIndex];
          if (match.currentScore === target - 1) {
            match.resultText = 'Match Tied';
          } else {
            match.resultText = `${defendingTeam.name} won by ${target - 1 - match.currentScore} run(s)`;
          }
          match.status = 'completed';
        }
        if (match.status === 'completed' && match.resultText) {
          const chasingTeam = match.teams[match.battingTeamIndex];
          const defendingTeam = match.teams[match.bowlingTeamIndex];
          const t1Roster = FRANCHISE_ROSTERS[defendingTeam.shortName] || FRANCHISE_ROSTERS.BLR;
          const t2Roster = FRANCHISE_ROSTERS[chasingTeam.shortName] || FRANCHISE_ROSTERS.MUM;

          await MatchHistory.create({
            matchId: `${matchId}-cycle-${match.cycleNumber}`,
            title: `${match.title} (Cycle #${match.cycleNumber})`,
            category: 'completed',
            format: match.format,
            matchCategory: match.matchCategory,
            venue: match.venue || 'M. Chinnaswamy Stadium, Bengaluru',
            team1: {
              ...t1Roster,
              score: match.innings1Summary
                ? `${match.innings1Summary.score}/${match.innings1Summary.wickets} (${match.innings1Summary.overs})`
                : undefined,
            },
            team2: {
              ...t2Roster,
              score: `${match.currentScore}/${match.currentWickets} (${formatOvers(match.legalBalls)})`,
            },
            groundUpdates: [
              { time: 'Full Time', text: match.resultText },
            ],
            scorecard: match.innings1Summary
              ? {
                  innings1: {
                    teamName: match.innings1Summary.teamName,
                    shortName: match.innings1Summary.shortName,
                    score: match.innings1Summary.score,
                    wickets: match.innings1Summary.wickets,
                    overs: match.innings1Summary.overs,
                    extras: match.innings1Summary.extras || { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
                    batsmanStats: match.innings1Summary.batsmanStats || [],
                    bowlerStats: match.innings1Summary.bowlerStats || [],
                    fallOfWickets: match.innings1Summary.fallOfWickets || [],
                  },
                  innings2: {
                    teamName: chasingTeam.name,
                    shortName: chasingTeam.shortName,
                    score: match.currentScore,
                    wickets: match.currentWickets,
                    overs: formatOvers(match.legalBalls),
                    extras: { ...match.extras },
                    batsmanStats: match.batsmanStats.map((b) => ({ ...b })),
                    bowlerStats: match.bowlerStats.map((b) => ({ ...b })),
                    fallOfWickets: match.fallOfWickets.map((f) => ({ ...f })),
                  },
                }
              : undefined,
            resultText: match.resultText,
            scheduledAt: new Date(),
            cycleNumber: match.cycleNumber,
          });
        }
      }

      await match.save();

      if (match.status === 'innings_break') {
        wsManager.broadcastGlobal({
          type: 'match_alert',
          subType: 'innings_break',
          matchId,
          title: match.title,
          message: `Innings Break: ${match.title} — Target ${match.target ?? match.currentScore + 1}`,
        });
      } else if (match.status === 'completed' && match.resultText) {
        wsManager.broadcastGlobal({
          type: 'match_alert',
          subType: 'match_result',
          matchId,
          title: match.title,
          message: `Result: ${match.resultText}`,
        });
      }

      // Score predictions if an over just completed
      if (overJustCompleted) {
        await scoreCompletedOver(matchId, ballDoc.innings, prevOver);
      }

      // Broadcast ball immediately via WebSocket (never wait for AI)
      const wsPayload: WsBallPayload = {
        type: 'ball',
        seq: ballDoc.seq,
        data: {
          innings: ballDoc.innings,
          over: ballDoc.over,
          ball: ballDoc.ball,
          isLegal: ballDoc.isLegal,
          runs: ballDoc.runs,
          batRuns: ballDoc.batRuns,
          extras: ballDoc.extras,
          extraType: ballDoc.extraType,
          wicket: ballDoc.wicket,
          wicketType: ballDoc.wicketType,
          batsman: ballDoc.batsman,
          bowler: ballDoc.bowler,
          commentary: ballDoc.commentary,
          timestamp: ballDoc.timestamp.toISOString(),
        },
      };
      wsManager.broadcastBall(matchId, wsPayload);
      wsManager.broadcastEvent(matchId, { type: 'match_update', data: match.toObject() });

      if (delivery.wicket) {
        void sendWicketPushNotifications({
          matchId,
          batsman: currentBatsman,
          score: `${match.currentScore}/${match.currentWickets}`,
        });
      }

      // Asynchronous AI commentary enrichment (non-blocking)
      void this.enrichBallCommentary(matchId, ballDoc._id.toString(), ballDoc);

      return ballDoc;
    } catch (err) {
      logger.error('Simulator tick error', {
        matchId,
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    } finally {
      this.tickingMatches.delete(matchId);
    }
  }

  public async resetMatch(matchId: string): Promise<void> {
    const match = await Match.findOne({ matchId });
    if (!match) return;
    const fresh = buildFreshMatchState(matchId, match.lastSeq, match.cycleNumber + 1, {
      format: match.format,
      matchCategory: match.matchCategory,
      totalOvers: match.totalOvers,
      maxInnings: match.maxInnings,
      venue: match.venue,
      day: match.day,
      session: match.session,
      team1Key: match.teams[0]?.shortName,
      team2Key: match.teams[1]?.shortName,
    });
    await Match.updateOne({ matchId }, { $set: fresh });
    await Ball.deleteMany({ matchId });
    wsManager.broadcastEvent(matchId, { type: 'match_reset', cycleNumber: match.cycleNumber + 1 });
  }

  public async undoLastBall(matchId: string): Promise<boolean> {
    const match = await Match.findOne({ matchId });
    if (!match) return false;
    const lastBall = await Ball.findOne({ matchId, innings: match.innings }).sort({ seq: -1 });
    if (!lastBall) return false;

    await Ball.deleteOne({ _id: lastBall._id });
    match.currentScore = Math.max(0, match.currentScore - lastBall.runs);
    if (lastBall.isLegal) {
      match.legalBalls = Math.max(0, match.legalBalls - 1);
      match.currentOver = Math.floor(match.legalBalls / 6);
    }
    if (lastBall.extraType === 'wide') match.extras.wides = Math.max(0, match.extras.wides - lastBall.extras);
    if (lastBall.extraType === 'no_ball') match.extras.noBalls = Math.max(0, match.extras.noBalls - lastBall.extras);
    if (lastBall.extraType === 'bye') match.extras.byes = Math.max(0, match.extras.byes - lastBall.extras);
    if (lastBall.extraType === 'leg_bye') match.extras.legByes = Math.max(0, match.extras.legByes - lastBall.extras);
    match.extras.total = Math.max(0, match.extras.total - lastBall.extras);

    const batStat = match.batsmanStats.find((b) => b.name === lastBall.batsman);
    if (batStat) {
      if (lastBall.extraType !== 'wide') batStat.balls = Math.max(0, batStat.balls - 1);
      batStat.runs = Math.max(0, batStat.runs - lastBall.batRuns);
      if (lastBall.batRuns === 4) batStat.fours = Math.max(0, batStat.fours - 1);
      if (lastBall.batRuns === 6) batStat.sixes = Math.max(0, batStat.sixes - 1);
      if (lastBall.wicket) {
        batStat.out = false;
        batStat.dismissalText = '';
      }
    }

    const bowlStat = match.bowlerStats.find((b) => b.name === lastBall.bowler);
    if (bowlStat) {
      if (lastBall.isLegal) bowlStat.legalBalls = Math.max(0, bowlStat.legalBalls - 1);
      if (lastBall.extraType !== 'bye' && lastBall.extraType !== 'leg_bye') {
        bowlStat.runs = Math.max(0, bowlStat.runs - lastBall.runs);
      }
      if (lastBall.wicket && lastBall.wicketType !== 'run_out') {
        bowlStat.wickets = Math.max(0, bowlStat.wickets - 1);
      }
    }

    if (lastBall.wicket) {
      match.currentWickets = Math.max(0, match.currentWickets - 1);
      match.fallOfWickets = match.fallOfWickets.slice(0, -1);
      match.striker = lastBall.batsman;
    }

    match.recentBalls = match.recentBalls.filter((b) => b.seq !== lastBall.seq);
    if (match.status === 'completed' || match.status === 'innings_break') {
      match.status = 'live';
      match.resultText = null;
    }
    await match.save();
    wsManager.broadcastEvent(matchId, { type: 'match_update', data: match.toObject() });
    return true;
  }

  private async enrichBallCommentary(
    matchId: string,
    ballId: string,
    ball: IBall
  ): Promise<void> {
    try {
      const settings = await getOrCreateAppSettings();
      if (!settings.aiCommentaryEnabled) return;

      const aiCommentary = await generateBallCommentary({
        innings: ball.innings,
        over: ball.over,
        ball: ball.ball,
        runs: ball.runs,
        batRuns: ball.batRuns,
        extras: ball.extras,
        extraType: ball.extraType,
        wicket: ball.wicket,
        wicketType: ball.wicketType,
        batsman: ball.batsman,
        bowler: ball.bowler,
      });

      if (aiCommentary && aiCommentary !== ball.commentary) {
        await Ball.updateOne({ _id: ballId }, { $set: { commentary: aiCommentary } });
        wsManager.broadcastEvent(matchId, {
          type: 'commentary',
          seq: ball.seq,
          data: { commentary: aiCommentary },
        });
      }
    } catch (err) {
      logger.warn('Async commentary enrichment failed', {
        seq: ball.seq,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
}

export const simulatorService = new SimulatorService();
