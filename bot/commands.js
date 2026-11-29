const {
  SlashCommandBuilder, ChannelType, PermissionFlagsBits,
  ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");
const { pool, getSetting, setSetting } = require("./db");
const { embed, isStaff, isTicketStaff, clean, isHttps, deny } = require("./utils");

const commands = [];
const add = (data, execute) => commands.push({ data, execute });
async function staffGate(i) { if (!isStaff(i)) { await deny(i); return false; } return true; }

add(new SlashCommandBuilder().setName("label").setDescription("KX Records label information")
  .addSubcommand(s => s.setName("info").setDescription("Show label information"))
  .addSubcommand(s => s.setName("stats").setDescription("Show live website and label statistics"))
  .addSubcommand(s => s.setName("staff").setDescription("Show configured Discord staff roles")),
async i => {
  const sub = i.options.getSubcommand();
  if (sub === "info") return i.reply({ embeds: [embed(".blank | KX Records", "Official label operations hub. Manage artists, website demos, releases, tickets and community operations.")] });
  if (sub === "staff") return i.reply({ embeds: [embed("Discord staff access", (process.env.KX_DISCORD_STAFF_ROLE_IDS || "").split(",").filter(Boolean).map(id => `<@&${id.trim()}>`).join("\n") || "No extra staff roles configured. Server administrators always have access.")], ephemeral: true });
  if (!await staffGate(i)) return;
  const [users, demos, pending, releases, tickets] = await Promise.all([
    pool.query("SELECT count(*)::int AS n FROM users"),
    pool.query("SELECT count(*)::int AS n FROM demos"),
    pool.query("SELECT count(*)::int AS n FROM demos WHERE status='pending'"),
    pool.query("SELECT count(*)::int AS n FROM kx_releases"),
    pool.query("SELECT count(*)::int AS n FROM kx_tickets WHERE status='open'")
  ]);
  return i.reply({ embeds: [embed("Live label statistics",
    `**Website accounts:** ${users.rows[0].n}\n**Website demo submissions:** ${demos.rows[0].n}\n**Pending demos:** ${pending.rows[0].n}\n**Catalog releases:** ${releases.rows[0].n}\n**Open tickets:** ${tickets.rows[0].n}`)] });
});

add(new SlashCommandBuilder().setName("artist").setDescription("Browse the existing KX website artist accounts")
  .addSubcommand(s => s.setName("list").setDescription("List artist accounts"))
  .addSubcommand(s => s.setName("find").setDescription("Find an artist by name")
    .addStringOption(o => o.setName("name").setDescription("Artist/account name").setRequired(true))),
async i => {
  const sub = i.options.getSubcommand();
  const term = sub === "find" ? `%${i.options.getString("name").trim()}%` : "%";
  const { rows } = await pool.query(
    "SELECT id,name,email,created_at FROM users WHERE role='artist' AND name ILIKE $1 ORDER BY lower(name) LIMIT 20", [term]
  );
  return i.reply({ embeds: [embed("KX artist accounts", rows.length
    ? rows.map((u,n) => `**${n+1}. ${clean(u.name,80)}** · \`${u.id}\``).join("\n")
    : "No matching artist accounts found.")], ephemeral: true });
});

add(new SlashCommandBuilder().setName("release").setDescription("Manage the KX Records release catalog")
  .addSubcommand(s => s.setName("add").setDescription("Add a release")
    .addStringOption(o => o.setName("title").setDescription("Track/project title").setRequired(true))
    .addStringOption(o => o.setName("artist").setDescription("Primary artist").setRequired(true))
    .addStringOption(o => o.setName("date").setDescription("Release date YYYY-MM-DD"))
    .addStringOption(o => o.setName("producer").setDescription("Producer(s)"))
    .addStringOption(o => o.setName("collaborators").setDescription("Collaborators"))
    .addStringOption(o => o.setName("artwork").setDescription("Artwork HTTPS URL"))
    .addStringOption(o => o.setName("link").setDescription("Streaming link HTTPS URL")))
  .addSubcommand(s => s.setName("list").setDescription("List catalog releases"))
  .addSubcommand(s => s.setName("upcoming").setDescription("Show planned releases"))
  .addSubcommand(s => s.setName("status").setDescription("Change release status")
    .addIntegerOption(o => o.setName("id").setDescription("Release ID").setRequired(true))
    .addStringOption(o => o.setName("status").setDescription("New status").setRequired(true)
      .addChoices({name:"Planned",value:"planned"},{name:"Scheduled",value:"scheduled"},{name:"Released",value:"released"},{name:"Cancelled",value:"cancelled"}))),
async i => {
  const sub = i.options.getSubcommand();
  if (sub === "add") {
    if (!await staffGate(i)) return;
    const title = clean(i.options.getString("title"),160), artist = clean(i.options.getString("artist"),120);
    const date = i.options.getString("date") || null, artwork = i.options.getString("artwork") || "", link = i.options.getString("link") || "";
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return i.reply({content:"Date must use YYYY-MM-DD.",ephemeral:true});
    if (artwork && !isHttps(artwork)) return i.reply({content:"Artwork URL must use HTTPS.",ephemeral:true});
    if (link && !isHttps(link)) return i.reply({content:"Streaming URL must use HTTPS.",ephemeral:true});
    const { rows } = await pool.query(
      `INSERT INTO kx_releases (title,artist,producer,collaborators,release_date,artwork_url,platform_url,created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [title,artist,clean(i.options.getString("producer"),120),clean(i.options.getString("collaborators"),200),date,artwork,link,i.user.id]
    );
    return i.reply({embeds:[embed("Release added",`**${title}** — ${artist}\nCatalog ID: \`#${rows[0].id}\`\nDate: ${date || "TBD"}`)]});
  }
  if (sub === "status") {
    if (!await staffGate(i)) return;
    const id = i.options.getInteger("id"), status = i.options.getString("status");
    const r = await pool.query("UPDATE kx_releases SET status=$1 WHERE id=$2 RETURNING title",[status,id]);
    return i.reply({content:r.rowCount ? `Updated **${clean(r.rows[0].title)}** to **${status}**.` : "Release not found.",ephemeral:true});
  }
  const upcoming = sub === "upcoming";
  const { rows } = await pool.query(
    `SELECT id,title,artist,release_date,status,platform_url FROM kx_releases ${upcoming ? "WHERE status IN ('planned','scheduled')" : ""} ORDER BY release_date NULLS LAST, id DESC LIMIT 20`
  );
  return i.reply({embeds:[embed(upcoming ? "Upcoming releases" : "KX release catalog",rows.length
    ? rows.map(r=>`\`#${r.id}\` **${clean(r.title,80)}** — ${clean(r.artist,80)} · ${r.release_date ? new Date(r.release_date).toISOString().slice(0,10) : "TBD"} · ${r.status}${r.platform_url ? ` · [Listen](${r.platform_url})` : ""}`).join("\n")
    : "No releases found.")]});
});

add(new SlashCommandBuilder().setName("submit").setDescription("Manage demos submitted through the existing website")
  .addSubcommand(s=>s.setName("queue").setDescription("View pending website demos"))
  .addSubcommand(s=>s.setName("review").setDescription("Review a website demo")
    .addStringOption(o=>o.setName("id").setDescription("Demo UUID from the dashboard").setRequired(true))
    .addStringOption(o=>o.setName("decision").setDescription("Review decision").setRequired(true)
      .addChoices({name:"Approve",value:"approved"},{name:"Reject",value:"rejected"},{name:"Reset to pending",value:"pending"}))),
async i=>{
  if(!await staffGate(i)) return;
  const sub=i.options.getSubcommand();
  if(sub==="queue"){
    const {rows}=await pool.query("SELECT id,artist_name,track_title,genre,submitted_at FROM demos WHERE status='pending' ORDER BY submitted_at DESC LIMIT 15");
    return i.reply({embeds:[embed("Pending website demos",rows.length?rows.map(d=>`**${clean(d.track_title,90)}** — ${clean(d.artist_name,80)} · ${clean(d.genre,40)}\nID: \`${d.id}\``).join("\n\n"):"The demo queue is clear.")],ephemeral:true});
  }
  const id=i.options.getString("id").trim(), status=i.options.getString("decision");
  const {rows}=await pool.query("UPDATE demos SET status=$1, reviewer_name=$2, updated_at=now() WHERE id=$3 RETURNING track_title,artist_name",[status,`Discord: ${i.user.username}`,id]);
  if(!rows.length) return i.reply({content:"Demo not found. Copy its full UUID from the website dashboard.",ephemeral:true});
  return i.reply({embeds:[embed("Website demo updated",`**${clean(rows[0].track_title)}** by ${clean(rows[0].artist_name)} is now **${status}**.\nThe website dashboard will show the same status.`)]});
});

add(new SlashCommandBuilder().setName("ticket").setDescription("KX label support tickets")
  .addSubcommand(s=>s.setName("panel").setDescription("Post the support ticket panel"))
  .addSubcommand(s=>s.setName("setup").setDescription("Configure ticket category and staff role")
    .addChannelOption(o=>o.setName("category").setDescription("Ticket channel category").addChannelTypes(ChannelType.GuildCategory).setRequired(true))
    .addRoleOption(o=>o.setName("staff_role").setDescription("Ticket staff role").setRequired(true)))
  .addSubcommand(s=>s.setName("claim").setDescription("Claim this ticket"))
  .addSubcommand(s=>s.setName("close").setDescription("Close this ticket")),
async i=>{
  const sub=i.options.getSubcommand();
  if(sub==="panel"){
    if(!await staffGate(i)) return;
    const row=new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId("kx_ticket_support").setLabel("Open support ticket").setStyle(ButtonStyle.Primary).setEmoji("🎫"),
      new ButtonBuilder().setCustomId("kx_ticket_ar").setLabel("Demo / A&R inquiry").setStyle(ButtonStyle.Secondary).setEmoji("🎵")
    );
    return i.reply({embeds:[embed("KX Records Support","Need help with a release, demo or label matter? Open a private ticket and the team will respond.")],components:[row]});
  }
  if(sub==="setup"){
    if(!await staffGate(i)) return;
    await setSetting(i.guildId,"ticket_category_id",i.options.getChannel("category").id);
    await setSetting(i.guildId,"ticket_staff_role_id",i.options.getRole("staff_role").id);
    return i.reply({content:"Ticket configuration saved.",ephemeral:true});
  }
  const {rows}=await pool.query("SELECT * FROM kx_tickets WHERE guild_id=$1 AND channel_id=$2 AND status='open'",[i.guildId,i.channelId]);
  const ticket=rows[0];
  if(!ticket) return i.reply({content:"This channel is not an open KX ticket.",ephemeral:true});
  if(sub==="claim"){
    if(!await isTicketStaff(i)) return deny(i);
    await pool.query("UPDATE kx_tickets SET claimed_by=$1 WHERE id=$2",[i.user.id,ticket.id]);
    return i.reply({content:`Ticket claimed by ${i.user}.`});
  }
  if(i.user.id!==ticket.user_id && !await isTicketStaff(i)) return deny(i);
  await pool.query("UPDATE kx_tickets SET status='closed',closed_at=now() WHERE id=$1",[ticket.id]);
  await i.reply({content:"Ticket closed. Channel will be deleted in 5 seconds."});
  setTimeout(()=>i.channel.delete("KX ticket closed").catch(()=>{}),5000);
});

add(new SlashCommandBuilder().setName("config").setDescription("Configure KX bot settings")
  .addSubcommand(s=>s.setName("welcome-channel").setDescription("Set welcome channel")
    .addChannelOption(o=>o.setName("channel").setDescription("Welcome channel").addChannelTypes(ChannelType.GuildText).setRequired(true)))
  .addSubcommand(s=>s.setName("autorole").setDescription("Set automatic member role")
    .addRoleOption(o=>o.setName("role").setDescription("Role to assign").setRequired(true))),
async i=>{
  if(!await staffGate(i)) return;
  const sub=i.options.getSubcommand();
  const key=sub==="autorole"?"autorole_id":"welcome_channel_id";
  const obj=i.options.get(sub==="autorole"?"role":"channel");
  await setSetting(i.guildId,key,obj.id);
  return i.reply({content:`Saved ${sub} configuration.`,ephemeral:true});
});

add(new SlashCommandBuilder().setName("mod").setDescription("Moderation tools")
  .addSubcommand(s=>s.setName("warn").setDescription("Warn a member")
    .addUserOption(o=>o.setName("member").setDescription("Member").setRequired(true))
    .addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
  .addSubcommand(s=>s.setName("warnings").setDescription("View member warnings")
    .addUserOption(o=>o.setName("member").setDescription("Member").setRequired(true)))
  .addSubcommand(s=>s.setName("timeout").setDescription("Timeout a member")
    .addUserOption(o=>o.setName("member").setDescription("Member").setRequired(true))
    .addIntegerOption(o=>o.setName("minutes").setDescription("Duration (1-10080)").setMinValue(1).setMaxValue(10080).setRequired(true))
    .addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
  .addSubcommand(s=>s.setName("kick").setDescription("Kick a member")
    .addUserOption(o=>o.setName("member").setDescription("Member").setRequired(true))
    .addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true)))
  .addSubcommand(s=>s.setName("ban").setDescription("Ban a member")
    .addUserOption(o=>o.setName("member").setDescription("Member").setRequired(true))
    .addStringOption(o=>o.setName("reason").setDescription("Reason").setRequired(true))),
async i=>{
  const sub=i.options.getSubcommand();
  if(!await staffGate(i)) return;
  const user=i.options.getUser("member");
  if(sub==="warnings"){
    const {rows}=await pool.query("SELECT id,reason,moderator_id,created_at FROM kx_warnings WHERE guild_id=$1 AND user_id=$2 ORDER BY id DESC LIMIT 10",[i.guildId,user.id]);
    return i.reply({embeds:[embed(`Warnings: ${user.username}`,rows.length?rows.map(w=>`#${w.id} · ${clean(w.reason,160)} · <@${w.moderator_id}>`).join("\n"):"No warnings recorded.")],ephemeral:true});
  }
  const reason=clean(i.options.getString("reason"),400);
  const member=await i.guild.members.fetch(user.id).catch(()=>null);
  if(!member) return i.reply({content:"Member not found in this server.",ephemeral:true});
  if(user.id===i.user.id || user.id===i.client.user.id) return i.reply({content:"You cannot target yourself or the bot.",ephemeral:true});
  try{
    if(sub==="warn"){
      await pool.query("INSERT INTO kx_warnings (guild_id,user_id,moderator_id,reason) VALUES ($1,$2,$3,$4)",[i.guildId,user.id,i.user.id,reason]);
      user.send(`You received a warning in ${i.guild.name}: ${reason}`).catch(()=>{});
      return i.reply({content:`Warned ${user}.`,ephemeral:true});
    }
    if(member.id===i.guild.ownerId) return i.reply({content:"Cannot moderate the server owner.",ephemeral:true});
    if(sub==="timeout"){
      if(!member.moderatable) return i.reply({content:"I cannot timeout this member. Check role hierarchy.",ephemeral:true});
      await member.timeout(i.options.getInteger("minutes")*60000,reason);
    } else if(sub==="kick"){
      if(!member.kickable) return i.reply({content:"I cannot kick this member. Check role hierarchy.",ephemeral:true});
      await member.kick(reason);
    } else if(sub==="ban"){
      if(!member.bannable) return i.reply({content:"I cannot ban this member. Check role hierarchy.",ephemeral:true});
      await member.ban({reason});
    }
    return i.reply({content:`${sub} completed for ${user}.`,ephemeral:true});
  }catch(error){return i.reply({content:`Action failed: ${error.message}`,ephemeral:true});}
});

add(new SlashCommandBuilder().setName("fun").setDescription("Community XP and swear jar")
  .addSubcommand(s=>s.setName("rank").setDescription("View XP rank")
    .addUserOption(o=>o.setName("member").setDescription("Member to check")))
  .addSubcommand(s=>s.setName("leaderboard").setDescription("Show server XP leaderboard"))
  .addSubcommand(s=>s.setName("jar").setDescription("View swear jar count")
    .addUserOption(o=>o.setName("member").setDescription("Member to check"))),
async i=>{
  const sub=i.options.getSubcommand(), user=i.options.getUser("member")||i.user;
  if(sub==="jar"){
    const {rows}=await pool.query("SELECT count FROM kx_jar WHERE guild_id=$1 AND user_id=$2",[i.guildId,user.id]);
    return i.reply({content:`🫙 ${user.username}: **${rows[0]?.count||0}** jar entries.`});
  }
  if(sub==="leaderboard"){
    const {rows}=await pool.query("SELECT user_id,points,level FROM kx_xp WHERE guild_id=$1 ORDER BY points DESC LIMIT 10",[i.guildId]);
    return i.reply({embeds:[embed("KX community leaderboard",rows.length?rows.map((r,n)=>`**${n+1}.** <@${r.user_id}> — Level ${r.level} · ${r.points} XP`).join("\n"):"No XP data yet.")]});
  }
  const {rows}=await pool.query("SELECT points,level FROM kx_xp WHERE guild_id=$1 AND user_id=$2",[i.guildId,user.id]);
  return i.reply({embeds:[embed(`${user.username}'s rank`,`**Level:** ${rows[0]?.level||0}\n**XP:** ${rows[0]?.points||0}`)]});
});

add(new SlashCommandBuilder().setName("help").setDescription("Show KX Records bot commands"), async i => {
  const description = [
    "**Label:** `/label info`, `/label stats`, `/label staff`",
    "**Artists:** `/artist list`, `/artist find`",
    "**Releases:** `/release add`, `/release list`, `/release upcoming`, `/release status`",
    "**Website demos:** `/submit queue`, `/submit review`",
    "**Tickets:** `/ticket panel`, `/ticket setup`, `/ticket claim`, `/ticket close`",
    "**Configuration:** `/config welcome-channel`, `/config autorole`",
    "**Moderation:** `/mod warn`, `/mod warnings`, `/mod timeout`, `/mod kick`, `/mod ban`",
    "**Community:** `/fun rank`, `/fun leaderboard`, `/fun jar`"
  ].join("\n");
  return i.reply({ embeds: [embed(".blank | KX Records — Commands", description)], ephemeral: true });
});

module.exports = { commands };
