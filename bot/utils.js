const { EmbedBuilder, PermissionFlagsBits } = require("discord.js");
const { getSetting } = require("./db");

const COLOR = 0x8B5CF6;
const footer = ".blank | KX Records • Label Operations";
const embed = (title, description = "") => new EmbedBuilder()
  .setColor(COLOR).setTitle(title).setDescription(description)
  .setFooter({ text: footer }).setTimestamp();

function staffRoleIds() {
  return (process.env.KX_DISCORD_STAFF_ROLE_IDS || "").split(",").map(v => v.trim()).filter(Boolean);
}
function isStaff(interaction) {
  if (interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return true;
  const ids = staffRoleIds();
  return ids.some(id => interaction.member?.roles?.cache?.has(id));
}
async function isTicketStaff(interaction) {
  if (isStaff(interaction)) return true;
  const roleId = await getSetting(interaction.guildId, "ticket_staff_role_id");
  return Boolean(roleId && interaction.member?.roles?.cache?.has(roleId));
}
function clean(value, max = 900) {
  return String(value ?? "").replace(/@everyone|@here/g, "@\u200b$&").slice(0, max);
}
function isHttps(value) {
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}
async function deny(interaction) {
  return interaction.reply({ content: "⛔ You don't have permission to use this command.", ephemeral: true });
}
module.exports = { embed, isStaff, isTicketStaff, clean, isHttps, deny };
