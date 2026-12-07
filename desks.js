const kalshi='https://kalshi.com';
const desk=(name,source,href,focus,market='/')=>({name,source,href,focus,market:kalshi+market});
export const desks=[
  desk('Cryptocurrency','CFTC Commitments of Traders','https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm','Exact settlement window, benchmark and precision. Independent spot is a comparison series.','/category/crypto'),
  desk('Sports game lines','NCAA scoreboards','https://www.ncaa.com/scoreboard','Align league, scheduled game, settlement status and overtime rules.','/category/sports/all-sports'),
  desk('Sports player props','NBA official stats','https://www.nba.com/stats','Resolve player identity, participation, stat definition and score corrections.','/category/sports/all-sports/all/props'),
  desk('Weather','National Weather Service','https://www.weather.gov/documentation/services-web-api','Check station or index, local cutoff, unit conversions and source maturity.'),
  desk('Economics','BLS release calendar','https://www.bls.gov/schedule/','Use the specified release, statistic, vintage, deadline and revision rules.'),
  desk('Financial markets','U.S. Treasury yield curve','https://home.treasury.gov/resource-center/data-chart-center/interest-rates','Match close, session, expiry, asset and benchmark precision.'),
  desk('Politics','Congress.gov','https://www.congress.gov/','Distinguish announcements, votes, publication dates and rules for final action.'),
  desk('Elections','Federal Election Commission results','https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/','Identify jurisdiction, certification authority, runoff treatment and recount rules.'),
  desk('Entertainment','Academy Awards','https://www.oscars.org/oscars','Match edition, award category, official announcement and corrections.'),
  desk('Science','U.S. Geological Survey','https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php','Match observation window, threshold, exclusions and data revision policy.'),
  desk('Technology','NASA mission updates','https://www.nasa.gov/missions/','Distinguish announcement, actual launch and successful milestone.'),
  desk('Energy','U.S. Energy Information Administration','https://www.eia.gov/petroleum/supply/weekly/','Separate storage and flow statistics from traded futures settlement prices.'),
  desk('Business','SEC EDGAR','https://www.sec.gov/search-filings','Match company identity, filing timestamp and effective corporate action.'),
  desk('Transportation','FAA National Airspace System status','https://nasstatus.faa.gov/','Separate official closures and traffic programs from individual flight outcomes.'),
  desk('Other markets','Federal Register','https://www.federalregister.gov/','Verify the controlling source and every settlement condition for the individual event.')
];
