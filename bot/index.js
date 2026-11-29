const {
  Client, GatewayIntentBits, Partials, Events, ActivityType,
  ChannelType, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle
} = require("discord.js");
const { pool, initBotDb, getSetting } = require("./db");
const { commands } = require("./commands");
const { embed, isTicketStaff, clean } = require("./utils");

if (!process.env.DISCORD_TOKEN) {
  console.error("DISCORD_TOKEN is required for the bot worker.");
  process.exit(1);
}
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  partials: [Partials.Channel]
});

client.once(Events.ClientReady, ready => {
  console.log(`[KX bot] Logged in as ${ready.user.tag}`);
  ready.user.setActivity(".blank | KX Records", {type:ActivityType.Watching});
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if(interaction.isChatInputCommand()){
      const command=commands.find(c=>c.data.name===interaction.commandName);
      if(command) await command.execute(interaction);
      return;
    }
    if(interaction.isButton() && ["kx_ticket_support","kx_ticket_ar"].includes(interaction.customId)){
      const categoryId=await getSetting(interaction.guildId,"ticket_category_id");
      const staffRoleId=await getSetting(interaction.guildId,"ticket_staff_role_id");
      if(!categoryId||!staffRoleId) return interaction.reply({content:"Tickets are not configured. Ask an administrator to run `/ticket setup`.",ephemeral:true});
      const {rows:existing}=await pool.query("SELECT channel_id FROM kx_tickets WHERE guild_id=$1 AND user_id=$2 AND status='open'",[interaction.guildId,interaction.user.id]);
      if(existing.length) return interaction.reply({content:`You already have an open ticket: <#${existing[0].channel_id}>`,ephemeral:true});
      const category=await interaction.guild.channels.fetch(categoryId).catch(()=>null);
      if(!category||category.type!==ChannelType.GuildCategory) return interaction.reply({content:"Configured ticket category not found.",ephemeral:true});
      const kind=interaction.customId.endsWith("_ar")?"Demo / A&R inquiry":"General support";
      const channel=await interaction.guild.channels.create({
        name:`ticket-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g,"").slice(0,90),
        type:ChannelType.GuildText,parent:category.id,
        topic:`KX Records ticket · ${kind} · ${interaction.user.id}`,
        permissionOverwrites:[
          {id:interaction.guild.roles.everyone.id,deny:[PermissionFlagsBits.ViewChannel]},
          {id:interaction.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.AttachFiles]},
          {id:staffRoleId,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ReadMessageHistory,PermissionFlagsBits.ManageMessages]},
          {id:client.user.id,allow:[PermissionFlagsBits.ViewChannel,PermissionFlagsBits.SendMessages,PermissionFlagsBits.ManageChannels,PermissionFlagsBits.ReadMessageHistory]}
        ]
      });
      await pool.query("INSERT INTO kx_tickets (guild_id,channel_id,user_id,category) VALUES ($1,$2,$3,$4)",[interaction.guildId,channel.id,interaction.user.id,kind]);
      const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("kx_ticket_close").setLabel("Close ticket").setStyle(ButtonStyle.Danger));
      await channel.send({content:`<@${interaction.user.id}> <@&${staffRoleId}>`,embeds:[embed(kind,"Thanks for contacting .blank | KX Records. Explain what you need help with and a staff member will respond.")],components:[row],allowedMentions:{users:[interaction.user.id],roles:[staffRoleId]}});
      return interaction.reply({content:`Your ticket is open: ${channel}`,ephemeral:true});
    }
    if(interaction.isButton()&&interaction.customId==="kx_ticket_close"){
      const {rows}=await pool.query("SELECT * FROM kx_tickets WHERE guild_id=$1 AND channel_id=$2 AND status='open'",[interaction.guildId,interaction.channelId]);
      const ticket=rows[0];
      if(!ticket) return interaction.reply({content:"This ticket is already closed.",ephemeral:true});
      if(interaction.user.id!==ticket.user_id&&!await isTicketStaff(interaction)) return interaction.reply({content:"Only the ticket opener or ticket staff can close this.",ephemeral:true});
      await pool.query("UPDATE kx_tickets SET status='closed',closed_at=now() WHERE id=$1",[ticket.id]);
      await interaction.reply({content:"Ticket closed. Channel will be deleted in 5 seconds."});
      setTimeout(()=>interaction.channel.delete("Ticket closed").catch(()=>{}),5000);
    }
  }catch(error){
    console.error("[KX bot] Interaction error:",error);
    if(interaction.isRepliable()){
      const payload={content:"Something went wrong processing that interaction.",ephemeral:true};
      if(interaction.deferred||interaction.replied) await interaction.followUp(payload).catch(()=>{});
      else await interaction.reply(payload).catch(()=>{});
    }
  }
});

client.on(Events.GuildMemberAdd,async member=>{
  const roleId=await getSetting(member.guild.id,"autorole_id");
  if(roleId) await member.roles.add(roleId).catch(error=>console.error("[KX bot] Autorole:",error.message));
  const channelId=await getSetting(member.guild.id,"welcome_channel_id");
  if(channelId){
    const channel=await member.guild.channels.fetch(channelId).catch(()=>null);
    if(channel?.isTextBased()) await channel.send({embeds:[embed("Welcome to KX Records",`Welcome ${member} to the community. Check out the label channels and say hello!`)]}).catch(()=>{});
  }
});

const profanity=(process.env.KX_DISCORD_PROFANITY_WORDS||"").split(",").map(w=>w.trim().toLowerCase()).filter(Boolean);
client.on(Events.MessageCreate,async message=>{
  if(!message.guild||message.author.bot) return;
  try{
    const now=Date.now();
    const {rows}=await pool.query("SELECT points,level,last_message_at FROM kx_xp WHERE guild_id=$1 AND user_id=$2",[message.guild.id,message.author.id]);
    const old=rows[0];
    if(!old||now-Number(old.last_message_at)>60000){
      const points=(old?.points||0)+Math.floor(Math.random()*8)+8;
      const level=Math.floor(Math.sqrt(points/100));
      await pool.query(
        `INSERT INTO kx_xp (guild_id,user_id,points,level,last_message_at) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (guild_id,user_id) DO UPDATE SET points=EXCLUDED.points,level=EXCLUDED.level,last_message_at=EXCLUDED.last_message_at`,
        [message.guild.id,message.author.id,points,level,now]
      );
      if(old&&level>old.level) await message.channel.send(`✨ ${message.author}, you reached **level ${level}**!`).catch(()=>{});
    }
    if(profanity.length&&profanity.some(word=>message.content.toLowerCase().includes(word))){
      await message.delete().catch(()=>{});
      await pool.query(
        `INSERT INTO kx_jar (guild_id,user_id,count) VALUES ($1,$2,1)
         ON CONFLICT (guild_id,user_id) DO UPDATE SET count=kx_jar.count+1`,
        [message.guild.id,message.author.id]
      );
    }
  }catch(error){console.error("[KX bot] Message handler:",error.message);}
});

process.on("unhandledRejection",error=>console.error("[KX bot] Unhandled rejection:",error));
(async()=>{
  await initBotDb();
  await client.login(process.env.DISCORD_TOKEN);
})().catch(error=>{console.error("[KX bot] Startup failed:",error);process.exit(1);});

process.on("SIGTERM",async()=>{await client.destroy();await pool.end();process.exit(0);});
process.on("SIGINT",async()=>{await client.destroy();await pool.end();process.exit(0);});
