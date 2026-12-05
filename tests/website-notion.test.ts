import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import type { WebsiteRecord } from "../contracts/website-sync.ts";
import type { StoredMedia } from "../contracts/sync.ts";
import type {BlockObjectResponse,PageObjectResponse,DataSourceObjectResponse} from "@notionhq/client";
import type {NotionReadClient} from "../src/server/notion/types.ts";
import {parseWebsiteNotionConfig} from "../src/server/notion/website-config.ts";
import {createWebsiteNotionRepository} from "../src/server/notion/website-repository.ts";
import {websitePolicy,runWebsiteSync} from "../scripts/website-sync/worker.ts";
import { configDigest, validateWebsiteRecord } from "../src/server/database/website-validation.ts";
import { readGameBoxArtPosition } from "../src/server/notion/game-case-fields.ts";
import { prepareSinglePage } from "../scripts/website-incremental-sync/source.ts";
import { createIndependentMediaPort } from "../scripts/website-incremental-sync/independent-media.ts";
import { createHostBudget } from "../scripts/website-incremental-sync/host-budget.ts";
import { ContentServiceError } from "../contracts/repository.ts";
const id=(n:number)=>n.toString(16).padStart(32,"0");
const rich=(value:string)=>({type:"text",plain_text:value,href:null,text:{content:value,link:null},annotations:{bold:false,italic:false,code:false,underline:false,strikethrough:false,color:"default"}});
function setup(){
 const sources=[{key:"games",kind:"game",enabled:true,dataSourceId:id(1),fields:{title:"Name",status:"Status",playedTime:"Hours",platformMinutes:"Minutes",playedDate:"Date"},playedTimeUnit:"hour",statusMap:{Clear:"clear",Playing:"playing"},publication:{mode:"all",allowlistPageIds:[]}},
 {key:"more-games",kind:"game",enabled:true,dataSourceId:id(2),fields:{title:"Name"},publication:{mode:"all",allowlistPageIds:[]}},
 {key:"about",kind:"page",enabled:true,pageId:id(3),pageKey:"about",fields:{title:"title"},publication:{mode:"allowlist",allowlistPageIds:[id(3)]}}];
 const config={schemaVersion:2,sources};
 const pages=new Map<string,PageObjectResponse>();
 const make=(n:number,parent:unknown,properties:unknown)=>({id:id(n),object:"page",parent,properties,cover:null,last_edited_time:"2026-10-10T12:00:00Z",archived:false,in_trash:false,is_archived:false}) as PageObjectResponse;
 const props={Name:{id:"title",type:"title",title:[rich("Synthetic Game")]},Status:{id:"s",type:"select",select:{name:"Clear"}},Hours:{id:"h",type:"number",number:45},Minutes:{id:"m",type:"number",number:0},Date:{id:"d",type:"date",date:null}};
 pages.set(id(10),make(10,{type:"data_source_id",data_source_id:id(1)},props));pages.set(id(20),make(20,{type:"data_source_id",data_source_id:id(2)},{Name:props.Name}));
 pages.set(id(3),make(3,{type:"page_id",page_id:id(900)},{title:{id:"title",type:"title",title:[rich("About synthetic site")]}}));
 pages.set(id(4),make(4,{type:"page_id",page_id:id(3)},{title:{id:"title",type:"title",title:[rich("Private descendant")]}}));
 const client:NotionReadClient={getPage:async key=>pages.get(key)??null,getBlock:async()=>null,
 getDataSource:async key=>({id:key,properties:Object.fromEntries(Object.entries(key===id(1)?props:{Name:props.Name}).map(([k,v])=>[k,{id:v.id,type:v.type}]))}) as DataSourceObjectResponse,
 listPages:async key=>[...pages.values()].filter(p=>p.parent.type==="data_source_id"&&p.parent.data_source_id===key),
 listBlocks:async owner=>owner===id(3)?[{id:id(101),type:"paragraph",parent:{type:"page_id",page_id:owner},paragraph:{rich_text:[rich("Body with formula "),{...rich("x^2"),type:"equation",equation:{expression:"x^2"}}]},archived:false,in_trash:false,has_children:false} as unknown as BlockObjectResponse]:[]};
 return {config,pages,client};
}
test("v2 Notion maps explicit states and zero time, automatically sees new direct rows and never admits About descendants",async()=>{
 const s=setup(),repo=createWebsiteNotionRepository({client:s.client,config:parseWebsiteNotionConfig(s.config)});
 let page=await repo.list("game");assert.equal(page.total,2);const game=page.items.find(i=>i.id===id(10))!;assert.equal(game.status,"clear");assert.deepEqual(game.playedTime,{value:0,unit:"minute"});assert.equal(game.playedDate,null);assert.equal(game.rating,null);
 const newPage=structuredClone(s.pages.get(id(10))!);newPage.id=id(11);s.pages.set(id(11),newPage);assert.equal((await repo.list("game")).total,3);
 assert.equal((await repo.getPage!("about"))?.document?.blocks[0].type,"paragraph");assert.equal(await repo.get("page",id(4)),null);assert.equal(await repo.resolvePublicPage(id(4)),null);
 const body=(await repo.getPage!("about"))!.document!.blocks[0];assert.equal(body.type,"paragraph");if(body.type==="paragraph")assert.equal(body.text[1].equation,true);
 const records=await repo.collectRecords();assert.equal(records.length,4);assert.equal(records.find(r=>r.detail.item.id===id(20))!.evidence.sourceKey,"more-games");
 const policy=await websitePolicy(s.client,s.config,600);assert.equal(policy.permits.length,1);assert.equal(policy.permits[0].id,id(3));assert.throws(()=>parseWebsiteNotionConfig({...s.config,sources:[{...s.config.sources[2],publication:{mode:"all",allowlistPageIds:[]}}]}));
});
test("v2 sync publishes only complete verified bodies and releases the lease after read failure",async()=>{
 const s=setup(),calls:string[]=[];let published=false;
 const writer={begin:async(_id:string,digest:string)=>({runId:_id,configDigest:digest,revision:"1",fence:"1",deniedPageIds:[]}),renew:async()=>{},stage:async()=>{calls.push("stage");},promote:async()=>{published=true;},fail:async()=>{calls.push("fail");}};
 const storage={put:async()=>{},read:async()=>new Uint8Array()};
 const report=await runWebsiteSync({client:s.client,config:s.config,mode:"publish",writer,storage});assert.equal(report.records,3);assert.equal(published,true);
 published=false;s.client.listBlocks=async()=>{throw Error("private upstream details");};await assert.rejects(runWebsiteSync({client:s.client,config:s.config,mode:"publish",writer,storage}));assert.equal(published,false);assert.equal(calls.at(-1),"fail");
});
test("v2 sync persists original cover dimensions in both its record and media descriptor",async()=>{
 const s=setup(),bytes=await sharp({create:{width:3,height:5,channels:3,background:"#4477aa"}}).png().toBuffer();
 s.pages.get(id(10))!.cover={type:"external",external:{url:"https://images.example.test/original.png"}};
 const config={...s.config,sources:s.config.sources.map((source,index)=>index===0?{...source,cover:{strategy:"native-page-cover"}}:source)};
 const records:WebsiteRecord[]=[],media:StoredMedia[]=[];let published=false;
 const writer={begin:async(runId:string,digest:string)=>({runId,configDigest:digest,revision:"1",fence:"1",deniedPageIds:[]}),renew:async()=>{},stage:async(_lease:unknown,rows:WebsiteRecord[],assets:StoredMedia[]=[])=>{records.push(...rows);media.push(...assets);},promote:async()=>{published=true;},fail:async()=>{}};
 const stored:Uint8Array[]=[];
 const report=await runWebsiteSync({client:s.client,config,mode:"publish",writer,storage:{put:async(_media,data)=>{stored.push(Buffer.from(data));},read:async()=>bytes},download:async()=>({bytes,mime:"image/png"})});
 assert.equal(published,true);assert.equal(report.media,1);assert.equal(stored.length,1);assert.deepEqual(stored[0],bytes);
 assert.deepEqual([media[0].width,media[0].height],[3,5]);
 const cover=records.find(row=>row.detail.item.id===id(10))!.detail.item.cover!;
 assert.deepEqual([cover.width,cover.height],[3,5]);assert.equal(cover.id,media[0].assetId);
});

test("v2 Notion collects the new game fields after the old estimate column is removed", async () => {
  const { client, config, pages } = setup();
  const game = pages.get(id(10))!;
  const companies = (name: string) => ({ id: name, name, color: "default" as const });
  Object.assign(game.properties, {
    Summary: { id: "summary", type: "rich_text", rich_text: [rich("Explore a synthetic world.")] },
    Developers: { id: "developers", type: "multi_select", multi_select: [companies("Example Studio")] },
    Publishers: { id: "publishers", type: "multi_select", multi_select: [companies("Example Publishing")] },
    Recording: { id: "recording", type: "url", url: "https://www.bilibili.com/video/BV1xx411c7AB/?p=1" },
  });
  const getDataSource = client.getDataSource;
  client.getDataSource = async key => {
    const schema = (await getDataSource(key))!;
    if (key === id(1)) Object.assign(schema.properties, game.properties);
    return schema;
  };
  Object.assign(config.sources[0]!.fields, {
    estimatedTime: "Removed Estimate", gameSummary: "Summary", developers: "Developers",
    publishers: "Publishers", playVideoUrl: "Recording",
  });
  const repository = createWebsiteNotionRepository({ client, config: parseWebsiteNotionConfig(config) });
  const item = (await repository.get("game", id(10)))!.item;
  assert.equal(Object.hasOwn(item, "estimatedTime"), false);
  assert.deepEqual(item.about, {
    summary: "Explore a synthetic world.", developers: ["Example Studio"], publishers: ["Example Publishing"],
  });
  assert.deepEqual(item.playVideo, { url: "https://www.bilibili.com/video/BV1xx411c7AB/", work: null });
});

test("route metadata checks preserve exact About authorization and never load blocks or images", async () => {
 const s=setup();s.client.listBlocks=async()=>{throw Error("Metadata must not load bodies");};
 const repo=createWebsiteNotionRepository({client:s.client,config:parseWebsiteNotionConfig(s.config),registerImage:async()=>{throw Error("Metadata must not register images");}});
 assert.equal((await repo.getContentMetadata!("game",id(10)))?.id,id(10));
 assert.equal((await repo.getContentMetadata!("page","about"))?.slug,"about");
 assert.equal(await repo.getContentMetadata!("page",id(4)),null);
 s.pages.get(id(10))!.in_trash=true;
 assert.equal(await repo.getContentMetadata!("game",id(10)),null);
});

test("Game rollups stay independent of stable experience years and do not expose platform rows", async () => {
 const s=setup(), page=s.pages.get(id(10))!;
 const original={start:"2023-06-01",end:"2023-08-01",time_zone:null};
 const latest={start:"2025-12-31T14:30:00Z",end:null,time_zone:null};
 const earliest={start:"2024-12-31T14:30:00Z",end:null,time_zone:null};
 Object.assign(page.properties, { Date:{id:"d",type:"date",date:original},Last:{id:"l",type:"rollup",rollup:{type:"date",date:latest,function:"latest_date"}},First:{id:"fp",type:"rollup",rollup:{type:"date",date:earliest,function:"earliest_date"}} });
 const getSchema=s.client.getDataSource;
 s.client.getDataSource=async key=>{
  const schema=await getSchema(key);
  if(schema&&key===id(1))Object.assign(schema.properties,{Last:{id:"l",name:"Last",type:"rollup",rollup:{relation_property_id:"pr",relation_property_name:"Platforms",rollup_property_id:"lp",rollup_property_name:"Last Played",function:(page.properties.Last as {rollup:{function:string}}).rollup.function}},First:{id:"fp",name:"First",type:"rollup",rollup:{relation_property_id:"pr",relation_property_name:"Platforms",rollup_property_id:"fp-src",rollup_property_name:"First Played",function:(page.properties.First as {rollup:{function:string}}).rollup.function}}});
  return schema;
 };
 const config={...s.config,sources:[{...s.config.sources[0],fields:{...s.config.sources[0].fields,lastPlayedDate:"Last",firstPlayedDate:"First"}},s.config.sources[1]]};
 s.client.listBlocks=async()=>{throw Error("Latest-play metadata must not load bodies");};
 const repo=createWebsiteNotionRepository({client:s.client,config:parseWebsiteNotionConfig(config),timeZone:()=>"Australia/Melbourne",registerImage:async()=>{throw Error("Metadata must not register media");}});
 const result=await repo.list("game",{year:2023});
 assert.equal((await repo.list("game",{year:2026})).total,0);
 assert.equal(result.total,1);
 assert.deepEqual(result.items[0].lastPlayedDate,{start:"2026-01-01",end:null,precision:"date"});
 assert.deepEqual(result.items[0].archiveDate,{start:"2023-08-01",end:null,precision:"date"});
 assert.deepEqual(result.items[0].firstPlayedDate,{start:"2025-01-01",end:null,precision:"date"});
 assert.deepEqual(result.items[0].playedDate,{start:"2023-06-01",end:"2023-08-01",precision:"date"});
 assert.deepEqual((await repo.getLibraryYears!("game")).years,[{year:2023,count:1}]);
 assert.equal(JSON.stringify(result).includes("relation"),false);
 assert.deepEqual(page.properties.Date,{id:"d",type:"date",date:original});
 page.properties.Date={id:"d",type:"date",date:{start:"2023-06-01",end:"2027-01-02",time_zone:null}};
 assert.deepEqual((await repo.getLibraryYears!("game")).years,[{year:2027,count:1}]);
 const laterManual=await repo.list("game",{year:2027});
 assert.deepEqual(laterManual.items[0].archiveDate,{start:"2027-01-02",end:null,precision:"date"});
 page.properties.Date={id:"d",type:"date",date:original};
 const originalStatus=page.properties.Status;
 page.properties.Status={id:"s",type:"select",select:{id:"playing",name:"Playing",color:"default"}};
 assert.deepEqual((await repo.getLibraryYears!("game",{status:"playing"})).years,[{year:2026,count:1}]);
 assert.equal((await repo.list("game",{status:"playing",year:2026})).items[0].archiveDate?.start,"2023-08-01");
 const rollup=page.properties.Last as { type:"rollup";rollup:{type:string;date:typeof latest|null;function:string} };
 rollup.rollup.date=null;
 assert.deepEqual((await repo.getLibraryYears!("game",{status:"playing"})).years,[{year:2023,count:1}]);
 page.properties.Status=originalStatus;
 rollup.rollup.type="incomplete";
 await assert.rejects(repo.getLibraryYears!("game"),error=>error instanceof ContentServiceError&&error.code==="CONTENT_UNAVAILABLE");
 rollup.rollup.type="unsupported";
 await assert.rejects(repo.list("game"),error=>error instanceof ContentServiceError&&error.code==="CONTENT_UNAVAILABLE");
 rollup.rollup.type="date";rollup.rollup.function="earliest_date";
 await assert.rejects(repo.list("game"),error=>error instanceof ContentServiceError&&error.code==="MISCONFIGURED");
 rollup.rollup.function="latest_date";
 const first=page.properties.First as {rollup:{type:string;date:typeof earliest|null;function:string}};
 first.rollup.date=null;
 assert.equal((await repo.list("game")).items[0].firstPlayedDate,null);
 first.rollup.type="incomplete";
 await assert.rejects(repo.list("game"),error=>error instanceof ContentServiceError&&error.code==="CONTENT_UNAVAILABLE");
 first.rollup.type="date";first.rollup.function="latest_date";
 await assert.rejects(repo.list("game"),error=>error instanceof ContentServiceError&&error.code==="MISCONFIGURED");
});

test("Game play platform formula is checked against the last-play rollup and the collection time zone", async () => {
 const s = setup(), page = s.pages.get(id(10))!, zone = "Australia/Melbourne";
 const last = "2026-11-22T01:10:00Z", previousDay = "2026-11-21T10:00:00Z", sameDay = "2026-11-21T14:10:00Z";
 const row = (when: string, provider: string, platform: string) => `${Date.parse(when)}|${provider}|${platform}`;
 const formula = (value: string) => { page.properties.Sources = { id: "p", type: "formula", formula: { type: "string", string: value } }; };
 const selectLast = (value: string) => { page.properties.Last = { id: "l", type: "date", date: { start: value, end: null, time_zone: null } }; };
 selectLast(last);
 formula([row(previousDay, "Nintendo", "Nintendo Switch 2"), row(sameDay, "PSN", "PS4"), row(last, "Steam", "PC"), row(sameDay, "PSN", "PS5")].join("\n"));
 const source = s.config.sources[0];
 const configured = { schemaVersion: 2, timeZone: zone,
  sources: [{ ...source, fields: { ...source.fields, lastPlayedDate: "Last", lastPlayedPlatforms: "p" } }] };
 const getSchema = s.client.getDataSource;
 s.client.getDataSource = async key => {
  const schema = await getSchema(key);
  if (schema && key === id(1)) Object.assign(schema.properties, { Last: { id: "l", name: "Last", type: "date", date: {} },
   Sources: { id: "p", name: "Sources", type: "formula", formula: { expression: "Synthetic formula" } } });
  return schema;
 };
 assert.throws(() => parseWebsiteNotionConfig({ ...configured, timeZone: undefined }));
 const repo = createWebsiteNotionRepository({ client: s.client, config: parseWebsiteNotionConfig(configured), timeZone: () => zone });
 const read = async () => (await repo.getContentMetadata!("game", id(10)))!;
 const dto = await read();
 assert.deepEqual(dto.lastPlayedPlatforms, ["PlayStation", "Steam"]);
 assert.deepEqual(dto.lastPlayedDate, { start: "2026-11-22", end: null, precision: "date" });
 assert.doesNotMatch(JSON.stringify(dto), /01:10|14:10|Nintendo Switch 2|PS4/);
 const later = "2026-11-22T17:00:00Z";
 selectLast(later);
 formula([row(last, "Steam", "PC"), row(later, "Nintendo", "Nintendo Switch 2")].join("\n"));
 assert.deepEqual((await read()).lastPlayedPlatforms, ["Switch 2"]);
 for (const bad of [row(last, "Steam", "PC"), row(later, "Account fixture", "Unknown"), `${row(later, "PSN", "PS5")}\ninvalid`,
  Array.from({ length: 25 }, () => row(later, "PSN", "PS5")).join("\n"), ""]) {
  formula(bad);
  assert.equal((await read()).lastPlayedPlatforms, null);
 }
 const legacy = { ...configured, sources: [{ ...source, fields: { ...source.fields, lastPlayedDate: "Last" } }] };
 const old = createWebsiteNotionRepository({ client: s.client, config: parseWebsiteNotionConfig(legacy), timeZone: () => zone });
 assert.equal(Object.hasOwn((await old.getContentMetadata!("game", id(10)))!, "lastPlayedPlatforms"), false);
});

test("Notion library years respect allowlists, trash and combined filters without reading bodies or media", async () => {
 const s=setup();
 const source=s.config.sources[0];
 const config={...s.config,sources:[{...source,fields:{...source.fields,platforms:"Platforms"},statusMap:{Clear:"clear",Platinum:"platinumed",Wishlist:"wishlist"},publication:{mode:"allowlist",allowlistPageIds:[id(10),id(11),id(12)]}},s.config.sources[1]]};
 const getDataSource = s.client.getDataSource!;
 s.client.getDataSource = async key => {
  const schema = await getDataSource(key);
  if (schema && key === id(1)) Object.assign(schema.properties, { Platforms: { id: "p", type: "multi_select", multi_select: { options: [] } } });
  return schema;
 };
 for(const [n,status,start,platforms] of [[10,"Clear","2025-12-31T14:30:00Z",["Steam", "Personal Computer"]],[11,"Platinum","2025-12-31T14:30:00Z",["PlayStation 4", "PlayStation 5"]],[12,"Wishlist",null,["Nintendo 3DS"]],[13,"Clear","2024-01-01",["Nintendo Switch 2"]]] as const) {
  const page=structuredClone(s.pages.get(id(10))!);page.id=id(n);
  Object.assign(page.properties,{Status:{id:"s",type:"select",select:{name:status}},Date:{id:"d",type:"date",date:start?{start,end:null,time_zone:null}:null},Platforms:{id:"p",type:"multi_select",multi_select:platforms.map(name=>({name}))}});
  s.pages.set(id(n),page);
 }
 s.client.listBlocks=async()=>{throw Error("Years must not read bodies");};
 let zone="Australia/Melbourne";
 const repo=createWebsiteNotionRepository({client:s.client,config:parseWebsiteNotionConfig(config),timeZone:()=>zone,registerImage:async()=>{throw Error("Years must not register media");}});
 const completedPlatforms = [{ key:"playstation",count:1 },{ key:"steam",count:1 },{ key:"pc",count:1 }];
 assert.deepEqual(await repo.getLibraryYears!("game",{status:"completed"}),{years:[{year:2026,count:2}],undatedCount:0,timeZone:zone,platforms:completedPlatforms,platformTotal:2});
 assert.deepEqual(await repo.getLibraryYears!("game",{status:"completed",platform:"steam"}),{years:[{year:2026,count:1}],undatedCount:0,timeZone:zone,platforms:completedPlatforms,platformTotal:2});
 assert.equal((await repo.list("game",{status:"completed",platform:"steam"})).total,1);
 assert.equal((await repo.getLibraryYears!("game",{status:"wishlist"})).undatedCount,1);
 const first=await repo.list("game",{status:"completed",year:2026,order:"title-asc",limit:1});assert.equal(first.total,2);
 const second=await repo.list("game",{status:"completed",year:2026,order:"title-asc",limit:1,cursor:first.nextCursor!});assert.equal(second.hasMore,false);assert.notEqual(first.items[0].id,second.items[0].id);
 assert.equal((await repo.list("game",{status:"wishlist",year:"undated"})).total,1);
 assert.equal((await repo.list("game",{year:2024})).total,0);
 zone="UTC";
 await assert.rejects(repo.list("game",{status:"completed",year:2026,order:"title-asc",limit:1,cursor:first.nextCursor!}),error=>error instanceof ContentServiceError&&error.code==="INVALID_QUERY");
 assert.equal((await repo.getLibraryYears!("game",{status:"completed"})).years[0].year,2025);
 s.pages.get(id(11))!.in_trash=true;
 assert.equal((await repo.getLibraryYears!("game",{status:"completed"})).years[0].count,1);
 assert.deepEqual((await repo.getLibraryYears!("game",{status:"completed"})).platforms,completedPlatforms.slice(1));
 s.client.listPages=async()=>{throw Error("Upstream failed");};
 await assert.rejects(repo.getLibraryYears!("game"));
});

test("v2 game cases publish original box art only for the selected edition and preserve the horizontal cover", async t => {
 const s = setup(), page = s.pages.get(id(10))!, artUrl = "https://images.example.test/case-art.png";
 const coverUrl = "https://images.example.test/case-horizontal.png";
 page.cover = { type: "external", external: { url: coverUrl } };
 const formula = { id: "pt", type: "formula" as const, formula: { type: "string" as const, string: "PSN|PS5|120\nPSN|PS4|18\nSteam|PC|0\nNintendo|Nintendo Switch 2|777" } };
 const edition = { id: "ap", type: "select" as const, select: { id: "ps5", name: "PS5", color: "default" as const } };
 const choice = (name: string) => ({ id: name, name, color: "default" as const });
 const position = { id: "crop", type: "select" as const, select: choice("靠上") as ReturnType<typeof choice> | null };
 const layout = { id: "layout", type: "rich_text" as const, rich_text: [] as ReturnType<typeof rich>[] };
 const props = {
   Platforms: { id: "p", type: "multi_select", multi_select: [
     { id: "ps", name: "PlayStation", color: "default" }, { id: "steam", name: "Steam", color: "default" }] },
   PlayTime: formula,
   ArtPlatform: edition,
   Position: position,
   Layout: layout,
   BoxArt: { id: "art", type: "files", files: [{ name: "original", type: "external", external: { url: artUrl } }] },
 };
 Object.assign(page.properties, props);
 const schema = s.client.getDataSource;
 s.client.getDataSource = async key => {
   const source = await schema(key);
   if (key === id(1)) Object.assign(source.properties, Object.fromEntries(
     Object.entries(props).map(([name, value]) => [name, { id: value.id, name, type: value.type }])));
   return source;
 };
 const primary = s.config.sources[0];
 const config = { ...s.config, sources: [{ ...primary, cover: { strategy: "native-page-cover" }, fields: {
   ...primary.fields, platforms: "Platforms", platformPlayTime: "PlayTime", boxArt: "BoxArt", boxArtPlatform: "ArtPlatform", boxArtPosition: "Position", boxArtLayout: "Layout",
 } }, ...s.config.sources.slice(1)] };
 const original = await sharp({ create: { width: 620, height: 820, channels: 3, background: "#557799" } }).png().toBuffer();
 const low = await sharp({ create: { width: 300, height: 500, channels: 3, background: "#446699" } }).png().toBuffer();
 let artBytes = original, artReads = 0;
 const run = async () => {
   const records: WebsiteRecord[] = [], media: StoredMedia[] = [];
   const stored = new Map<string, Uint8Array>();
   const writer = { begin: async (runId: string, digest: string) => ({
       runId, configDigest: digest, revision: "1", fence: "1", deniedPageIds: [] }),
     renew: async () => {}, promote: async () => {}, fail: async () => {},
     stage: async (_lease: unknown, pages: WebsiteRecord[], assets: StoredMedia[] = []) => { records.push(...pages); media.push(...assets); },
   };
   await runWebsiteSync({ client: s.client, config, mode: "publish", writer,
     storage: { put: async (descriptor, data) => { stored.set(descriptor.assetId, data); },
       read: async descriptor => stored.get(descriptor.assetId)! },
     download: async url => { if (url === artUrl) artReads++; return { bytes: url === artUrl ? artBytes : low, mime: "image/png" }; },
   });
   const record = records.find(row => row.detail.item.id === id(10))!;
   const game = record.detail.item;
   if (game.kind !== "game") assert.fail("Expected a game");
   return { game, record, media, stored };
 };

 const good = await run();
 assert.deepEqual(good.game.platformPlayTime, [
   { platform: "PlayStation", time: { value: 2.3, unit: "hour" } },
   { platform: "Steam", time: { value: 0, unit: "hour" } },
 ]);
 assert.deepEqual([good.game.cover?.width, good.game.cover?.height], [300, 500]);
 assert.deepEqual([good.game.boxArt?.width, good.game.boxArt?.height], [620, 820]);
 assert.equal(good.game.boxArtPosition, "top");
 assert.equal(good.game.boxArtLayout, undefined);
 assert.deepEqual(good.stored.get(good.game.boxArt!.id), original);
 assert.equal(artReads, 1);
 assert.equal(good.media.length, 2);
 const legacyChoice = props.Platforms.multi_select[0];
 props.Platforms.multi_select[0] = choice("PlayStation 5");
 const editionLabel = await run();
 assert.deepEqual(editionLabel.game.platformPlayTime, [
   { platform: "PlayStation 5", time: { value: 2.3, unit: "hour" } },
   { platform: "Steam", time: { value: 0, unit: "hour" } },
 ]);
 assert.deepEqual(editionLabel.game.boxArt, good.game.boxArt);
 assert.equal(editionLabel.game.boxArtPosition, good.game.boxArtPosition);
 assert.doesNotThrow(() => validateWebsiteRecord(editionLabel.record));
 props.Platforms.multi_select[0] = legacyChoice;

 for (const [name, expected] of [["靠下", "bottom"], ["居中", "center"], ["未知", undefined], [null, undefined]] as const) {
   position.select = name === null ? null : choice(name);
   assert.equal(readGameBoxArtPosition(page, "Position"), expected ?? null);
 }
 position.select = choice("靠上");
 for (const boxArtPosition of ["top", "center", "bottom", null] as const) {
   assert.doesNotThrow(() => validateWebsiteRecord({ ...good.record, detail: { ...good.record.detail, item: { ...good.game, boxArtPosition } } }));
 }
 for (const boxArtPosition of ["靠上", "left", 0, { align: "top" }]) {
   const invalid = structuredClone(good.record);
   Object.assign(invalid.detail.item, { boxArtPosition });
   assert.throws(() => validateWebsiteRecord(invalid));
 }

 const selected = edition.select;
 Object.assign(edition, { select: null });
 const fallback = await run();
 assert(!Object.hasOwn(fallback.game, "boxArt") && !Object.hasOwn(fallback.game, "platformPlayTime"));
 assert.equal(fallback.game.boxArtPosition, "top");
 assert.equal(fallback.media.length, 1);
 assert.equal(artReads, 2);
 edition.select = selected;

 artBytes = low;
 const small = await run();
 assert.equal(small.game.boxArt, null);
 assert.equal(small.media.length, 1);
 assert.equal(artReads, 3);

 artBytes = original;
 edition.select.name = "PS4";
 assert.equal((await run()).game.boxArt, null);
 assert.equal(artReads, 3);
 edition.select.name = "PS5";
 formula.formula.string = "PSN|PS5|120\nSteam|PC|200";
 assert.equal((await run()).game.boxArt, null);
 assert.equal(artReads, 3);

 formula.formula.string = "PSN|PS5|120\nSteam|PC|0";
 const squareBytes = await sharp({ create: { width: 640, height: 640, channels: 3, background: "#557799" } }).png().toBuffer();
 artBytes = squareBytes;
 layout.rich_text = [rich('{"mode":"contain"}')];
 const square = await run();
 assert.deepEqual(square.game.boxArtLayout, { mode: "contain", playStationModel: "PS5" });
 assert.deepEqual(square.stored.get(square.game.boxArt!.id), squareBytes);
 assert.doesNotThrow(() => validateWebsiteRecord(square.record));
 const wrong = structuredClone(square.record);
 Object.assign(wrong.detail.item, { boxArtLayout: { mode: "contain", playStationModel: "PS4" }, platforms: ["PS5", "Steam"], platformPlayTime: null });
 assert.throws(() => validateWebsiteRecord(wrong));
 layout.rich_text = [rich('{"mode":"retail","window":[0,0,640,720]}')];
 const outside = await run();
 assert.equal(outside.game.boxArt, null);
 assert.equal(outside.game.boxArtLayout, undefined);
 layout.rich_text = [];


 page.cover = null;
 formula.formula.string = "PSN|PS5|120\nSteam|PC|0";
 const parsed = parseWebsiteNotionConfig(config);
 const budget = createHostBudget();
 t.after(() => budget.close());
 const port = createIndependentMediaPort({ budget, cached: () => null,
   download: async () => ({ bytes: low, mime: "image/png" }),
   storage: { put: async () => assert.fail("Undersized artwork must not reach storage"),
     read: async () => assert.fail("Undersized artwork must not be staged") },
 });
 const options = { client: s.client, config: parsed, expectedConfigDigest: configDigest(parsed), ordinal: 0,
   ticket: { operationId: "fixture", sourceKey: primary.key, pageKey: page.id, generation: 1, reasons: ["content" as const] },
   signal: budget.signal, prepareImage: port.prepare,
 };
 const prepared = await prepareSinglePage(options);
 assert.equal(prepared.outcome, "ready");
 if (prepared.outcome !== "ready" || prepared.record.detail.item.kind !== "game") assert.fail();
 assert.equal(prepared.record.detail.item.boxArt, null);
 assert.deepEqual(prepared.media, []);

 s.client.listBlocks = async () => { position.select = choice("靠下"); return []; };
 assert.deepEqual(await prepareSinglePage(options), { outcome: "pending", code: "SOURCE_CHANGED_DURING_PREPARATION" });

 s.client.listBlocks = async () => { formula.formula.string = "PSN|PS5|120\nSteam|PC|200"; return []; };
 assert.deepEqual(await prepareSinglePage(options), { outcome: "pending", code: "SOURCE_CHANGED_DURING_PREPARATION" });
});
