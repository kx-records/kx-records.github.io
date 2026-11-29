const { REST, Routes } = require("discord.js");
const { commands } = require("./commands");
const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID;
const guildId = process.env.DISCORD_GUILD_ID;
if (!token || !clientId) {
  console.error("Set DISCORD_TOKEN and DISCORD_CLIENT_ID before registering commands.");
  process.exit(1);
}
(async()=>{
  const rest=new REST({version:"10"}).setToken(token);
  const body=commands.map(c=>c.data.toJSON());
  if(guildId){
    await rest.put(Routes.applicationGuildCommands(clientId,guildId),{body});
    console.log(`Registered ${body.length} commands to test guild ${guildId}.`);
  }else{
    await rest.put(Routes.applicationCommands(clientId),{body});
    console.log(`Registered ${body.length} global commands. Global propagation can take time.`);
  }
})().catch(error=>{console.error(error);process.exit(1);});
