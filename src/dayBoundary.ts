import type {Mode} from './dayModel';
import {minutes} from './guideHours';
import type {TravelAnswers} from './travelPreferences';

// A trip starts at the terminal, and ends after security and boarding.
// The planner and the detailed day both reserve these same intervals.
export const arrivalMinutes=30, luggageMinutes=25;
export const arrivalAt=(answers:TravelAnswers,latest=780)=>
  answers.arrivalTime?minutes(answers.arrivalTime):Math.min(780,latest);
export const preferredTime=(start?:string,pace?:string)=>start?minutes(start):pace==='Relaxed'?600:pace==='Full'?480:540;
export const departureAt=(answers:TravelAnswers,preferred:number,lateHop=false)=>
  answers.departureTime?minutes(answers.departureTime):lateHop?1290:Math.max(1080,preferred+510);
export const departureModeFor=(point?:string)=>/station|rail|train|火车|高铁|站/i.test(point??'')?'train':'flight';
export const boardingMinutes=(mode:Mode,slow:boolean)=>mode==='flight'?(slow?180:150):slow?90:75;
export const departureRide=(mode:Mode)=>mode==='flight'?60:35;
