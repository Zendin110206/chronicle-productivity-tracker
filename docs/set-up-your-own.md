# Set up your own copy

You need about fifteen minutes and three free accounts: [GitHub](https://github.com), [Supabase](https://supabase.com) for the data, and [Vercel](https://vercel.com) for the website. Nothing here costs money.

If you only want to look around first, run `pnpm demo`. It needs none of this. See the [readme](../README.md#try-it-in-one-minute).

## 1. Copy the code

Open [the repository](https://github.com/Zendin110206/chronicle-productivity-tracker), press **Fork**, and keep the suggestion. Then download your fork:

```bash
git clone https://github.com/YOUR-NAME/chronicle-productivity-tracker.git
cd chronicle-productivity-tracker
pnpm install
```

You need [Node.js](https://nodejs.org/) 24 and [pnpm](https://pnpm.io/installation) for that.

## 2. Make the database

1. In the [Supabase dashboard](https://supabase.com/dashboard), press **New project**. Any name is fine. Choose a region near you and keep the free plan. Let Supabase generate the database password, and store it somewhere safe. Chronicle never needs it, but you need it for the next step.
2. Install the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) and connect the folder with your project. The reference is the part after `/project/` in the address of the dashboard.

   ```bash
   supabase login
   supabase link --project-ref YOUR-PROJECT-REF
   ```

3. Create the tables, and publish the small function that creates accounts:

   ```bash
   supabase db push --remote
   supabase functions deploy create-account
   ```

   Both show what they are going to do and ask you first. Answer with `y`.

Without the CLI it works as well: open the **SQL Editor** in the dashboard and run the files in [`supabase/migrations`](../supabase/migrations) one after the other, in the order of their names. Then create a function called `create-account` under **Edge Functions**, paste [its code](../supabase/functions/create-account/index.ts), and turn off **Verify JWT** for it. People who create an account have no token yet, and the function checks by itself whether sign-ups are open.

## 3. Put the website online

1. In [Vercel](https://vercel.com/new), import your fork. Vercel sees that it is a Next.js project, so there is nothing to choose.
2. Add these two environment variables. You find both values in Supabase, under **Project Settings**, **API Keys**.

   | Name                                   | Value                                      |
   | -------------------------------------- | ------------------------------------------ |
   | `NEXT_PUBLIC_SUPABASE_URL`             | `https://YOUR-PROJECT-REF.supabase.co`     |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the key that begins with `sb_publishable_` |

   Both are public on purpose. What protects your time is your password and the rules inside of the database. Never put a **secret** key here.

3. Press **Deploy**.

## 4. Create your account, right away

Open your new address and create an account. **The first account becomes the owner**, and after that nobody else can sign up. So do this before you share the address with anybody.

If somebody was faster, nothing is lost: delete that user in Supabase under **Authentication**, **Users**, and the door is open again.

Later you can let a friend in. In Chronicle, go to **Settings**, **Account**, and turn on **Let other people create an account**. Turn it off again when your friend is in. Everybody only sees their own time.

## 5. Make "Forgot your password?" work

In Supabase, open **Authentication**, **URL Configuration**. Set the **Site URL** to the address of your website, and add the same address followed by `/**` to the **Redirect URLs**, for example `https://my-chronicle.vercel.app/**`.

One thing to know: the mail service that is built into Supabase only writes to members of your Supabase team, and only a few times per hour. So use the same e-mail address for Chronicle as for Supabase. For friends with other addresses you would have to connect a mail service of your own under **Authentication**, **Emails**.

## Put it on your phone

Open your address on the phone.

- **Android:** in Chrome, tap the three dots and choose **Add to home screen**.
- **iPhone:** in Safari, tap **Share** and choose **Add to Home Screen**.

## Backups

The free plan of Supabase makes no backups for you. In Chronicle, go to **Settings**, **Your data**, and press **Download backup** once in a while. Once a month is a good habit.

You can restore the file in the same place, in the same account or in a completely new one. Sessions that are already there are never doubled or changed, so you cannot break anything by restoring twice.

## Get a new version

1. On GitHub, open your fork and press **Sync fork**. Vercel publishes the new version by itself.
2. If there are new files in `supabase/migrations`, get them with `git pull` and run `supabase db push --remote`. If the function has changed, also run `supabase functions deploy create-account`.

## What the free plans allow

As of December 2026, for one person this is far more than enough:

- **Supabase** gives you 500 MB of database. A session needs less than one kilobyte, so that is a few hundred years of studying.
- **Supabase** puts a free project to sleep after a week without visitors. Chronicle calls its database a few times per day (see [`vercel.json`](../vercel.json)), so your holiday does not count as one.
- **Vercel** is free for personal use.

Should the database be asleep anyway, Chronicle tells you so. Open the project in the Supabase dashboard and press **Resume project**. Your data is still there, and you have a whole year to do that.

## When something does not work

| What you see                                   | What to do                                                                                                                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Connect a database first"                     | The two environment variables are missing. Add them in Vercel under **Settings**, **Environment Variables**, and deploy again. They only count for new deployments. |
| "The database is not set up yet"               | The migrations did not run, or not all of them. Do step 2 again.                                                                                                    |
| "The database is asleep"                       | Open the project in the Supabase dashboard and press **Resume project**.                                                                                            |
| "The database has reached its free limit"      | Look at **Usage** in the Supabase dashboard. All free projects of one team share the limits, so another project may be the reason.                                  |
| "Chronicle cannot reach the server" on sign-up | The function `create-account` is missing, or **Verify JWT** is still on.                                                                                            |
| "This copy is private"                         | Sign-ups are closed. Sign in instead, or open them in the settings with the account of the owner.                                                                   |
| The link in the e-mail opens the wrong page    | Do step 5.                                                                                                                                                          |
| You forgot your password and no e-mail comes   | Your Chronicle address is not a member of the Supabase team. Add it there for a moment, or set a new password in the dashboard under **Authentication**, **Users**. |
| "On this device" does not go away              | Chronicle cannot reach the database. Your time is safe on this device and is sent as soon as it can. Keep the browser data until the status says "Saved".           |

## Run it on your own computer with your own database

Copy `.env.example` to `.env.local`, fill in the two values from step 3, and start it with `pnpm dev`. The website is at <http://localhost:3000>.

With Docker you can also have the complete Supabase on your computer: run `supabase start`, and take the address and the publishable key from its output.

## Delete everything

In Supabase, delete your user under **Authentication**, **Users**. All of its categories and sessions go with it. Or delete the whole project, and the one on Vercel as well.
