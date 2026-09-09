# Household agent server

Decision record and runbook. Revised 8 September 2026.

This is the living plan for Cody. It came from a Claude artifact, kept at
`docs/household-agent-server.html`, which renders the same content with working
progress checkboxes. When the two differ, this file wins.

Identifiers D1 to D7 and O1 to O3 are stable. Reuse them when you revise, and
never renumber. They stay valid after an item resolves, so earlier references
keep working.

An always-on, low-power, isolated host for the family chief-of-staff agent and
the data it keeps. Reachable from both phones, at home and away.

| | |
|---|---|
| Status | Hardware decided, purchase pending |
| Blocking the order | 1 item |
| Blocking deployment | 2 decisions |

## The short version

Settled, 5:

- Dedicated box, not the gaming PC
- New mini PC, not the 2080 tower
- Native Linux, not WSL
- Buy complete, 16 GB minimum
- Tailscale only, no port forwards

Blocks the order, 1:

- **O1** Does the tower hold a transferable M.2 2280 NVMe drive? The answer
  moves the budget by a few hundred dollars at current NAND prices. Nothing else
  stops you ordering.

Blocks deployment, 2:

- **D6** What the agent stack actually is
- **D7** Where family memory lives

Both have a recommendation below. Neither changes which box you buy.

## 01 Decisions

Five are settled. Two are proposed and need a call before Phase 4.

### D1 Dedicated box, not the gaming PC. Settled

Run the agent on a separate always-on host.

The gaming PC runs Windows, WSL, Steam, and a heavily modded Skyrim install that
pulls third-party binaries. That is a real attack surface. It is not one to put
family data behind. The second benefit is uptime. Services stop going down for
game-driver reboots.

The separation is worth exactly what the secrets hygiene is worth. A mini PC
with sloppy token handling is no safer than the gaming PC. D7 and the credential
rules in Phase 4 are where this decision either pays off or does not.

### D2 New mini PC, not the old 2080 tower. Settled

Buy a mini PC. Do not repurpose the 2080 machine as the server.

Power is the argument, and the arithmetic holds up.

| Cost of running the tower instead | |
|---|---|
| Tower idle draw | 60 to 100 W |
| Mini PC idle draw | 6 to 10 W |
| Difference, at the midpoint | 74 W |
| Hours per year | 8,760 |
| Extra energy per year | 648 kWh |
| Avista residential rate, approximate | $0.105 / kWh |
| Extra cost per year | about $68 |
| Payback on a $200 mini PC | about 2.9 years |

Verify the rate on a current Avista bill before quoting it to anyone. The
conclusion survives a wide margin of error either way.

Power is not even the strongest reason. An aging PSU running at 24-hour duty is
the most likely failure point in the whole plan, and it fails at 3 a.m. with the
family calendar on it. Pulling the 2080 saves only about $20 a year and removes
the single reason to prefer the tower, which is local inference.

Rejected alternatives:

- **Mac mini.** The base M6 is $899 for 16 GB and 256 GB after two
  memory-shortage price rises from $599. Its advantage is unified memory for
  local inference, which is not a requirement. Docker on macOS also runs inside
  a Linux VM, so you pay overhead on a machine you cannot upgrade.
- **DGX Spark, $4,699.** 273 GB/s of memory bandwidth makes it slow on dense
  models. It is a CUDA development workstation, not an appliance. It buys
  nothing the agent needs.

### D3 Native Linux, not WSL. Settled

Ubuntu Server 24.04 LTS or Debian, headless, on bare metal.

WSL assumes a logged-in Windows session. It inherits Windows Update reboots,
NAT'd inbound networking, and the full attack surface of a consumer OS. Running
WSL on the main PC is a compromise forced by that machine being a gaming box.
The server has no such constraint, so it should not carry the compromise.

### D4 Buy complete, not barebone. Settled

Buy a mini PC that ships with RAM and SSD installed. 16 GB minimum.

DDR5 and NVMe roughly tripled to quadrupled through 2026 as wafer capacity moved
to AI HBM. A populated box now costs less than the box plus the memory bought
separately. No relief is expected before late 2027, so waiting is not a
strategy.

Prefer socketed SO-DIMM over soldered RAM. It keeps expansion open, and 16 GB is
the floor rather than the target. The stack in D6 sits near 3 GB resident, so
16 GB leaves room to add a service without a second purchase in a market where
memory is the expensive part.

### D5 Tailscale only, no port forwards. Settled

Both phones reach the agent over Tailscale. No public ingress and no
internet-facing reverse proxy.

Tailscale is already in use and already works. Write the ACLs so the phones
reach the agent interface and the server cannot open connections back. Put the
interface behind a MagicDNS name so it reads as an ordinary URL rather than an
IP and a port. Phase 3 has the ACL and the exact command.

This decision also makes the move cheaper. There are no port forwards to
recreate, so the new house's ISP and router do not matter. See
[Relocation constraint](#10-relocation-constraint).

### D6 What the agent stack is. Superseded by D10

The proposal was LibreChat for asking, a scheduled worker for doing, and
Postgres under both. It was never settled, and the memory format changed before
it was. Markdown files replaced Postgres, which removed the reason for most of
the stack.

Superseded by **D10** in [ARCHITECTURE.md](ARCHITECTURE.md). The original
reasoning stays at [The agent stack](#02-the-agent-stack) as the record of why.

### D7 Where family memory lives. Superseded by D9

The recommendation was Postgres authoritative, restic to Backblaze B2, and
GitHub out of the family-data path entirely.

Superseded by **D9** in [ARCHITECTURE.md](ARCHITECTURE.md), which reverses it:
memory is a git repo pushed to private GitHub in plaintext. The threat analysis
in [Where memory lives](#03-where-memory-lives) did not become wrong, and it is
worth rereading before anyone reopens this. D9 records what was traded and why.

## 02 The agent stack

> **Superseded by D10.** Read [ARCHITECTURE.md](ARCHITECTURE.md) for the stack
> being built. This section stays because the asking-and-doing split it argues
> for survived, and because the four-option comparison is worth having on
> record. What changed is the memory format. Markdown files replaced Postgres,
> and that removed LibreChat, Mongo, and Postgres along with it.

Undecided in the source document, and the reason Phase 4 is a single line. Here
is the shape I would build.

A chief of staff does two different jobs, and most stacks only do one.

**Asking.** Someone opens a URL and asks a question. This needs a chat
interface, conversation history, and a phone-friendly layout.

**Doing.** Nobody asks. The agent sweeps the calendar at 6 a.m., finds the
conflict, and says so. It notices the bill date. It writes the weekly digest.
This needs a scheduler and tool access. It needs no interface at all.

A chat interface alone gives you the Claude app with extra steps. A scheduled
script alone gives you cron with a large API bill. The value sits in both halves
sharing one memory store, so the thing you told it on Tuesday shows up in
Saturday's digest.

| Option | What it is | Time to working | Control | Covers |
|---|---|---|---|---|
| Off-the-shelf chat | LibreChat or Open WebUI pointed at the Claude API. LibreChat speaks MCP for tools. | Hours | Low | Asking only |
| Agent SDK service | Your own Python or TypeScript service, your tools, your interface. | Weeks | Full | Both, once written |
| Headless Claude Code | Claude Code in a container, driven over a thin API. | Days | Medium | Doing well, asking awkwardly |
| Split stack | Chat interface for asking. Scheduled worker for doing. One store under both. | Days | Medium-high | Both |

Time to working assumes evenings, not full days.

**Recommendation.** Build the split stack. You get a family-usable surface in a
weekend, so the thing exists and gets used instead of staying a plan. The
proactive half is a few hundred lines and needs no interface. Either half can be
replaced without touching the other. And because neither half owns the data, D7
stays a free choice rather than a rewrite.

What that means in the compose file:

- **chat.** LibreChat. Bound to 127.0.0.1 only. Published to the tailnet by
  `tailscale serve`, never by a Docker port on 0.0.0.0.
- **mongo.** LibreChat's own store. This holds conversations, not family memory.
  Do not conflate them.
- **postgres.** Family memory, authoritative. Add pgvector if the agent needs
  semantic recall over notes. This is the thing you back up.
- **worker.** The proactive half. Python with the Claude Agent SDK, woken by a
  systemd timer. Reads and writes postgres. Sends its output to the chat
  interface or to a push channel.
- **mcp-\*.** One tool server per capability: calendar, files, memory. Each gets
  its own scoped credential, so a compromise of one does not hand over the rest.

That is roughly 2 to 3 GB resident on a 16 GB box. Comfortable. Nothing here
runs a model locally, so every heavy operation is an outbound HTTPS call and an
N150 is not the bottleneck. The Claude API round trip is.

**Where the money actually goes.** Electricity is $6 a year on this box. API
usage is the real recurring cost, and a daily digest plus ad-hoc family chat is
not free. Create a separate API key for the server and set a spend limit on it,
before the first run rather than after the first bill.

## 03 Where memory lives

> **Superseded by D9, which went the other way.** Memory is now a git repo
> pushed to private GitHub in plaintext. This section is not wrong and was not
> refuted. It was read, and the tradeoff it describes was accepted on purpose so
> that memory can be read and edited from github.com. Reread it before anyone
> reopens the question. The classification rule at the end of this section
> survives intact and matters more now, not less: with plaintext offsite, the
> never-store tier is the only thing between a leaked credential and a repo on
> someone else's disk.

You flagged GitHub-authoritative memory for separate discussion. It deserves it,
and it has an answer.

A private GitHub repository is access-controlled. It is not confidential. GitHub
holds the keys, can be compelled to produce the contents, and can be breached.
"Private" describes who is allowed to read it, not who is able to. Anything the
agent writes there sits in plaintext on someone else's disk.

That is tolerable for source code. Family memory is a different class of data.
Schedules, children's details, medical notes, home address, financial dates.
Higher sensitivity than almost any repository you own.

### The threat that actually gets you

It is not GitHub reading your repository. It is these three, in this order of
likelihood.

1. **A leaked token.** The agent holds a credential that reads the whole store.
   One logged environment variable, one committed `.env`, one debug endpoint,
   and the store is readable by whoever found it.
2. **Account takeover.** A GitHub account compromise exposes everything at once
   and leaves no trace on your hardware.
3. **Blast radius.** One repository holding everything means one credential is
   total loss. There is no partial failure.

### Four options

| Option | Plaintext leaves the house | Version history | Agent can search it | Cost |
|---|---|---|---|---|
| GitHub authoritative, plaintext | Yes | Yes, native | Yes | Custody of the data |
| GitHub, client-side encrypted | No | Useless diffs | Only after decrypting locally | Key management, no grep |
| Local authoritative, encrypted offsite backup | No | Yes, restic snapshots | Yes | About $2 a month |
| Local authoritative, encrypted GitHub mirror | No | Yes, twice | Yes | One more thing to maintain |

**Recommendation.** Take the third. Postgres on the server is authoritative,
restic to Backblaze B2 is the offsite copy, and GitHub leaves the family-data
path entirely.

The reason is that GitHub was chosen for two things you already have. It gave
you reach from anywhere, and Tailscale gives you that. It gave you version
history, and restic snapshots give you that. So GitHub buys convenience you have
already bought once, and charges plaintext custody for it. Keep a fine-grained
GitHub token only if the agent works on code, which is a different job with
different data.

### Classify the data whichever option you pick

Write this rule once. Put it in the agent's system prompt, and enforce it in the
write path so it does not depend on a model following instructions.

- **Never stored.** Passwords, account numbers, card numbers, SSNs, API keys.
  Not in memory, not in a note, not "temporarily". The agent should refuse and
  say why.
- **Local only.** Medical detail, children's school and schedule specifics, home
  address, financial detail. Stays on the server and in the encrypted backup.
  Never in a plaintext remote store.
- **Freely stored.** Reminders, shopping lists, general notes, anything that
  identifies nobody.

Tag data when it arrives, not when it leaves. By export time nothing remembers
what a row was, and the classifier has to guess.

## 04 Hardware

Candidates carried from the research. Verify every price at order time.

| Option | Price | Idle | Notes |
|---|---|---|---|
| Beelink EQ14 (N150) | $190-220 | ~6 W | Dual 2.5GbE. Default pick. |
| Beelink EQ12 (N100) | ~$165 | ~7 W | 16 GB, socketed SO-DIMMs. |
| GMKtec NucBox G3 / G5 | $130-250 | 6-10 W | Budget tier. Check the BIOS before committing. |
| Used Lenovo M720q / OptiPlex 7060 Micro | $150-220 | 15-20 W | 6-core i5-8500T. More container headroom, triple the idle draw. |

Prices are as recorded during the research conversation. Memory and NAND moved
fast through 2026, so treat these as a shortlist rather than a quote.

### Check before you click buy

- **Memory.** 16 GB installed, and socketed SO-DIMM rather than soldered.
  Product photos of the open case usually settle this faster than the spec
  sheet.
- **Storage.** One M.2 2280 NVMe slot, ideally a second slot or a 2.5" SATA bay.
  This is where O1 lands.
- **Power behavior.** The BIOS must offer "power on after AC loss". Without it
  the box stays dark after every outage until someone walks over and presses the
  button, which defeats the whole point of always-on. Budget boards sometimes
  omit it. Check the manual, not the listing.
- **Network.** 2.5GbE is nice. 1GbE is fine. The bottleneck is the WAN link and
  the API round trip, not the LAN.
- **Warranty.** This box runs unattended for years. A vendor with a returns
  process is worth $20 over one without.

## 05 Open items

### O1 Does the tower hold a transferable NVMe drive? Blocks the order

If yes, it moves to most mini PCs and saves several hundred dollars at current
NAND prices. Three things have to be true, and one command answers the first
two.

```sh
lsblk -o NAME,SIZE,TRAN,ROTA,MODEL
sudo smartctl -a /dev/nvme0n1 | grep -Ei 'percentage used|power on hours|media errors'
```

`TRAN` reads `nvme` or `sata`. An M.2 stick that reports `sata` is M.2 SATA, and
it will not work in an NVMe-only slot. Then confirm the physical length is 2280,
which is 22 mm wide by 80 mm long. Measure it if the label does not say.

**Do not skip the wear check.** Percentage Used above roughly 10% on a drive you
are about to run at 24-hour duty as the family data store is a false economy.
Buy new. The saving is not worth restoring from backup in a year.

If the tower has only 2.5" SATA SSDs, confirm the mini PC you pick has a SATA
bay before ordering.

### O2 Does the RAM transfer? Resolved: no

No. The tower uses full-size DDR4 DIMMs and mini PCs take SO-DIMMs. They are not
compatible, and no adapter is worth using. Budget for memory as a new cost,
which is the whole reason D4 says buy the box populated.

### O3 Does the 2080 box stay alive as a second node? Decide later

Defer this for one month after the agent is running. The question is whether
local inference turns out to be a real requirement or a thing you assumed you
wanted. A month of actual use answers it, and no answer before then is better
than a guess.

If you keep it: replace the PSU first, around $80, because it is the most likely
failure point at 24-hour duty. If you do not: it costs about $60 a year to leave
powered on for a capability you are not using.

## 06 Runbook

Work top to bottom.

### Phase 0 Decide the two open designs

Does not block the order. Does block Phase 4, and both take an evening of
thinking rather than any work.

- [ ] Settle **D6**, the agent stack. Read the split-stack argument. Accept it
      or pick another option, then write the compose skeleton before any
      hardware arrives. The skeleton is written, at `deploy/compose.yml`. The
      decision itself is still open.
- [ ] Settle **D7**, where memory lives. The recommendation drops GitHub from
      the data path. If you keep GitHub, write the classification rule first,
      not after.
- [x] Write the data classification rule. Three tiers, one paragraph. It goes in
      the system prompt and in the write path. Required either way. Done, and
      enforced in code at `src/cody/classification.py`.

### Phase 1 Data migration

Do this first. The install wipes disks, and this is the only step in the plan
that cannot be undone.

- [ ] Inventory the source before anything moves. Counts and total size, written
      down. You cannot verify a copy against a number you never took.
- [ ] Copy photos and personal data to the current PC. Copy two, of three.
- [ ] Verify the copy by opening files. Check counts and total size against the
      inventory. Do not trust a progress bar.
- [ ] Establish the third copy offsite. Encrypted restic to Backblaze B2. Two
      copies in one house is one flood, fire, or theft away from zero.
- [ ] Restore from the offsite copy and diff it. Not a check run. An actual
      restore to a scratch directory, compared file by file.
- [ ] Store the restic password somewhere that is not this machine. Password
      manager and a printed copy. Lose it and the backup is noise.

```sh
# inventory, then back up
find /path/to/data -type f | wc -l
du -sh /path/to/data

export RESTIC_REPOSITORY=b2:your-bucket-name:server
export RESTIC_PASSWORD_FILE=/root/.restic-pass   # chmod 600
export B2_ACCOUNT_ID=... B2_ACCOUNT_KEY=...

restic init
restic backup /path/to/data
restic check --read-data-subset=10%

# the test that actually matters
restic restore latest --target /tmp/restore-test
diff -r /path/to/data /tmp/restore-test && echo "RESTORE VERIFIED"
```

**Stop. Do not pass this line.** Do not wipe the tower until `diff -r` returns
clean and three copies exist. An untested backup is not a backup, it is a belief
about a backup. Everything after this point is recoverable. This step is not.

### Phase 2 Hardware

Order once O1 has an answer.

- [ ] Resolve **O1** on the tower while it still boots. Run the `lsblk` and
      `smartctl` checks above. Do it before Phase 1 wipes anything.
- [ ] Order the mini PC. Against the buy checklist, including the AC-loss BIOS
      setting.
- [ ] Transfer the NVMe if O1 resolved yes.
- [ ] Set "power on after AC loss" in the BIOS. First thing, before the OS
      install. Easy to forget and invisible until the first outage.
- [ ] If keeping the tower for **O3**: clean it, replace the PSU, check SMART on
      every drive.

### Phase 3 Base OS and network

The order of these steps matters. Do not close a door before you have confirmed
the other one opens.

- [ ] Install Ubuntu Server 24.04 LTS, minimized, no desktop.
- [ ] Create your user, install your SSH key, disable password login.
- [ ] Enable unattended-upgrades, with an automatic reboot window. A headless
      box that never reboots runs a known-vulnerable kernel for months.
- [ ] Install Tailscale and join the tailnet.
- [ ] Enroll both phones and tag them. Your wife gets her own Tailscale login,
      not a shared account. Access that depends on you is not access.
- [ ] Confirm SSH over the tailnet works from a phone, before locking down the
      firewall.
- [ ] Write the ACLs and apply them.
- [ ] Close the firewall to everything except the tailnet.
- [ ] Install Docker. Bind every published port to 127.0.0.1.

Unattended upgrades, `/etc/apt/apt.conf.d/52unattended-upgrades-local`:

```
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
```

Turn the reboot on. The usual objection is uptime, and uptime is not a virtue on
a box whose job is to be current. 4 a.m. costs the family nothing.

Firewall:

```sh
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow in on tailscale0
sudo ufw allow 41641/udp   # tailscale direct connections
sudo ufw enable
```

Tailscale ACLs. Your requirement was that phones reach the interface and the
server cannot initiate back. Tailscale ACLs gate who opens a connection, so that
requirement is expressible exactly.

```json
{
  "tagOwners": {
    "tag:server": ["autogroup:owner"],
    "tag:family": ["autogroup:owner"]
  },
  "acls": [
    { "action": "accept",
      "src": ["tag:family"],
      "dst": ["tag:server:443"] },

    { "action": "accept",
      "src": ["autogroup:owner"],
      "dst": ["tag:server:22,443"] }
  ],
  "ssh": [
    { "action": "accept",
      "src": ["autogroup:owner"],
      "dst": ["tag:server"],
      "users": ["autogroup:nonroot"] }
  ]
}
```

No rule names `tag:server` as a source, so the server cannot open a connection
to anything on the tailnet. The requirement is met by an absence, which is the
part worth remembering when you edit this file later.

A real URL, not an IP and a port:

```sh
sudo tailscale serve --bg --https=443 http://127.0.0.1:3080
```

That gives you `https://server.your-tailnet.ts.net` with a valid certificate, no
port in the URL, and nothing published to the internet.

**Never run this command.** `tailscale funnel` looks like `tailscale serve` and
does the opposite. It publishes the service to the public internet, which is
precisely what D5 exists to prevent. The flag difference is one word.

Docker, and two traps:

- **The docker group is root.** Adding your user to the docker group grants
  root-equivalent access to the host. It is a convenience, not a hardening step,
  and it is often mistaken for one. Either run rootless Docker, or keep Docker
  root-owned and use `sudo docker`.
- **Docker writes its own firewall rules.** A published port written as
  `3080:3080` gets an iptables rule that bypasses UFW and exposes the service on
  every interface, including the LAN. UFW will still report the port as blocked.
  Always write `127.0.0.1:3080:3080`, and let `tailscale serve` be the only
  thing that reaches it.

Container hardening, per service:

```yaml
services:
  chat:
    user: "10001:10001"
    read_only: true
    tmpfs: [ /tmp ]
    cap_drop: [ ALL ]
    security_opt: [ "no-new-privileges:true" ]
    ports: [ "127.0.0.1:3080:3080" ]
    env_file: /etc/agent/chat.env   # root:root, chmod 600
```

### Phase 4 Services, credentials, backups

Where D1 either pays off or does not. The box separation is worth what the
secrets hygiene is worth.

- [ ] Deploy the agent stack via compose.
- [ ] Create a separate Anthropic API key for the server, and set a spend limit
      on it. Separate so you can revoke it without touching anything else.
      Limited so a loop costs you an evening, not a month.
- [ ] Scope every other credential to one thing. If you keep GitHub, a
      fine-grained token limited to the single repo. Never the general-purpose
      PAT. Same discipline for every key.
- [ ] Put secrets in root-owned env files at 0600, outside any git repository.
      Not in `compose.yml`. Confirm with `git check-ignore -v .env` before the
      first commit.
- [ ] Restore family data to the server as the authoritative store.
- [ ] Schedule encrypted restic backups on a systemd timer.
- [ ] Dump Postgres to a file first, then back up the file. Never point restic
      at a live database directory. The snapshot restores as a corrupt database
      and you find out during the outage.
- [ ] Test a restore from the new backup. Second time you have done this. It
      stays worth doing.
- [ ] Assign the MagicDNS name and verify from both phones, off home wifi.
      Cellular data, standing outside. Not the same wifi with a different SSID.
- [ ] Put the monthly restore test in the calendar as a recurring event. A good
      first job for the agent is reminding you about it.

`/etc/systemd/system/agent-backup.timer`:

```ini
[Timer]
OnCalendar=daily
RandomizedDelaySec=1h
Persistent=true
```

`Persistent=true` is the reason to use a timer rather than cron. A run missed
while the box was down catches up on the next boot instead of vanishing.

The backup itself:

```sh
docker compose exec -T postgres pg_dump -U agent -Fc agent > /var/backups/agent.dump
restic backup /var/backups /etc/agent
restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 12 --prune
```

### Phase 5 Handoff

The system is not finished when it works. It is finished when it works without
you.

- [ ] Write the one-page card. What the URL is. What "it stopped responding"
      looks like. The one command that restarts it. Who to ask. Where the backup
      lives and what the restic password unlocks.
- [ ] Walk your wife through the card once, out loud, with the phone in hand. A
      card nobody has read is a card nobody can use.
- [ ] Confirm her access does not depend on your account. Her own Tailscale
      identity, her own login to the interface.
- [ ] Store the restic password where she can reach it. If the backup only opens
      for you, it does not protect the family. It protects you.

## 07 When it is actually done

Six statements. All of them true, tested rather than assumed.

- [ ] Both phones open the agent at an HTTPS name, on cellular, with no prompt
      beyond Tailscale.
- [ ] Pulling the power and plugging it back in returns the service without
      anyone touching the box.
- [ ] A restore from the offsite backup produced a working database, and you
      watched it happen.
- [ ] An external port scan of the home IP shows nothing new.
- [ ] The agent did something useful nobody asked it to do. Otherwise it is a
      chat window, and you already had one.
- [ ] Your wife fixed something using the card, without calling you.

## 08 Costs

One-time spend is small and known. Recurring spend has one unknown, and it is
not the electricity.

| Item | When | Amount | Note |
|---|---|---|---|
| Mini PC, populated | Once | $190-220 | Default pick, 16 GB |
| NVMe drive | Once | $0-180 | Zero if O1 resolves yes |
| Tower PSU | Once | $80 | Only if O3 keeps it alive |
| Electricity | Yearly | ~$6 | 6 W continuous at $0.105/kWh |
| Backblaze B2 | Monthly | ~$2 | Scales with what you store |
| Claude API | Monthly | Capped by you | The line item to watch. Set the limit before the first run. |

The tower kept alive for O3 adds about $60 a year in power on top of the PSU.

## 09 Deferred, deliberately

Each of these has a reason and a trigger to revisit. None is an oversight.

- **Plex.** Nice to have, not required. Storage is what blows the budget. NAS
  drives rose about 46% between September 2025 and January 2026, and the 8 TB
  and 16 TB bands carry the worst per-terabyte pricing. Revisit after the move.
- **Local inference.** The mini PC cannot do it, and nothing in the agent design
  needs it. Revisit only if a real requirement shows up after a month of running
  the agent, which is the same trigger as O3.
- **Full-disk encryption on root.** On an always-on headless box it defends
  against physical theft only. It also forces either a passphrase at every boot,
  which breaks unattended restart, or TPM auto-unlock, which weakens the
  protection it was bought for. Encrypt the backup target instead, which Phase 1
  already does.

## 10 Relocation constraint

The Seattle and Eastside move is pending, and it shapes what you are allowed to
build.

Everything above fits in a backpack. Do not add drive bays or rack hardware that
has to be disassembled and re-racked at the other end.

D5 pays off here in a way that is easy to miss. There are no port forwards, so
nothing is tied to the current router, the current ISP, or the current public IP.
The box comes up on the new network and the phones find it. Keep the ACL policy
file in version control and the network survives the move as configuration
rather than as something you have to remember.

One thing does need doing on arrival. Re-verify the AC-loss BIOS setting after
the move, because a box that travelled and got plugged into a new outlet is
exactly when you find out it was never set.
