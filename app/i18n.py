"""Testi dell'interfaccia in inglese (predefinito) e italiano.

Ogni chiave ha una coppia (EN, IT). I numeri tra graffe si riempiono con t("chiave", n=...).
Regola dei testi: solo parole del progetto (mappa, percorso, cordolo, gradino, ascensore,
stazione, velocità), nessuno slogan, nessun numero inventato.
"""
from flask import session, request

LANGS = ("en", "it")
DEFAULT_LANG = "en"

S = {
    # ---- generale e navigazione
    "skip": ("Skip to content", "Vai al contenuto"),
    "brand_line": ("Accessible routes in Milan", "Percorsi accessibili a Milano"),
    "nav_how": ("How it works", "Come funziona"),
    "nav_examples": ("Example routes", "Percorsi d'esempio"),
    "nav_login": ("Log in", "Accedi"),
    "nav_signup": ("Create account", "Crea un account"),
    "nav_home": ("Home", "Home"),
    "nav_plan": ("Plan", "Pianifica"),
    "nav_places": ("Places", "Luoghi"),
    "nav_profile": ("Profile", "Profilo"),
    "nav_logout": ("Log out", "Esci"),
    "nav_menu": ("Menu", "Menu"),
    "nav_main": ("Main", "Principale"),
    "lang_label": ("Language", "Lingua"),
    "lang_other": ("Italiano", "English"),
    "close": ("Close", "Chiudi"),

    # ---- copertina
    "hero_h1": ("Routes in Milan you can actually take.", "I percorsi a Milano che puoi fare davvero."),
    "hero_p": ("OpenAccessMap plans your trip around high kerbs, steps and stations without a working lift, at the speed you move.",
               "OpenAccessMap calcola il tragitto evitando cordoli alti, gradini e stazioni con l'ascensore fermo, alla velocità a cui ti muovi."),
    "hero_try": ("Try a route", "Prova un percorso"),
    "hero_plan": ("Plan your own", "Calcola il tuo"),
    "hero_open": ("Open the planner", "Apri il planner"),
    "film_alt": ("Map of Milan. The shortest route from Via Melchiorre Gioia to Lima metro station crosses 17 kerbs; Lima has no step-free access; the route is then redrawn around the kerbs.",
                 "Mappa di Milano. Il percorso più corto da via Melchiorre Gioia alla fermata Lima passa su 17 cordoli; Lima non ha accesso senza gradini; il percorso viene ridisegnato evitando i cordoli."),
    "beat_usual": ("The shortest way from Via Melchiorre Gioia to Lima is {m} m. It crosses {k} kerbs that are not marked as lowered.",
                   "La strada più corta da via Melchiorre Gioia a Lima è lunga {m} m. Passa su {k} cordoli non segnati come ribassati."),
    "beat_station": ("In our data, Lima metro station has no step-free access. The lifts of {n} stations are checked every hour.",
                     "Nei nostri dati la fermata Lima non ha accesso senza gradini. Gli ascensori di {n} stazioni sono controllati ogni ora."),
    "beat_barriers": ("Each orange dot is a barrier mapped in OpenStreetMap. In Milan there are {n}.",
                      "Ogni punto arancio è una barriera mappata in OpenStreetMap. A Milano sono {n}."),
    "beat_access": ("The accessible route is {m} m: {d} m longer, without those kerbs.",
                    "Il percorso accessibile è lungo {m} m: {d} m in più, senza quei cordoli."),
    "beat_end": ("Do the same for your trip.", "Fai lo stesso per il tuo tragitto."),
    "film_note": ("Routes in this sequence are computed on OpenStreetMap data. Map data © OpenStreetMap contributors.",
                  "I percorsi di questa sequenza sono calcolati sui dati OpenStreetMap. Dati della mappa © contributori di OpenStreetMap."),
    "chapters": ("Chapters", "Capitoli"),
    "ch_city": ("Milan", "Milano"),
    "ch_usual": ("Shortest way", "Strada più corta"),
    "ch_station": ("Station", "Stazione"),
    "ch_barriers": ("Barriers", "Barriere"),
    "ch_access": ("Accessible route", "Percorso accessibile"),

    "how_h2": ("How a route is calculated", "Come si calcola un percorso"),
    "how_1_h": ("Choose start and arrival", "Scegli partenza e arrivo"),
    "how_1_p": ("Type an address in Milan or pick one of your saved places.", "Scrivi un indirizzo di Milano o scegli uno dei tuoi luoghi salvati."),
    "how_2_h": ("Say how you move", "Di' come ti muovi"),
    "how_2_p": ("Wheelchair or on foot, with or without public transport, and the speed you keep in km/h.",
                "Sedia a rotelle o a piedi, con o senza mezzi pubblici, e la velocità che tieni in km/h."),
    "how_3_h": ("Read the route and its obstacles", "Leggi il percorso e i suoi ostacoli"),
    "how_3_p": ("The map shows the route and every known obstacle on it, each with a Street View link. A list gives every leg with times and lines.",
                "La mappa mostra il percorso e ogni ostacolo noto lungo la strada, ciascuno con il link a Street View. Un elenco riporta ogni tratto con orari e linee."),

    "data_h2": ("What the map knows", "Cosa sa la mappa"),
    "data_points": ("points mapped from OpenStreetMap", "punti mappati da OpenStreetMap"),
    "data_barriers": ("barriers: {motor} for motor and {visual} for visual disability", "barriere: {motor} per disabilità motoria e {visual} visiva"),
    "data_kerbs": ("kerbs not marked as lowered", "cordoli non segnati come ribassati"),
    "data_crossings": ("pedestrian crossings", "attraversamenti pedonali"),
    "data_lifts": ("lifts", "ascensori"),
    "data_stations": ("metro stations checked every hour", "stazioni della metro controllate ogni ora"),
    "data_note": ("Counts from the project's data files, extracted from OpenStreetMap with Overpass queries.",
                  "Conteggi dai file di dati del progetto, estratti da OpenStreetMap con query Overpass."),

    "st_h2": ("Stations without step-free access", "Stazioni senza accesso senza gradini"),
    "st_p": ("{n} of {total} metro stations in today's data. Wheelchair routes do not use them.",
             "{n} stazioni della metro su {total} nei dati di oggi. I percorsi in sedia a rotelle non le usano."),
    "st_empty": ("Station data is not available right now.", "I dati delle stazioni non sono disponibili ora."),

    "ex_h2": ("Six routes to try, no account needed", "Sei percorsi da provare, senza account"),
    "ex_p": ("Each one opens the real result page. The calculation takes a few seconds.",
             "Ognuno apre la vera pagina del risultato. Il calcolo richiede qualche secondo."),
    "ex_open": ("Open route", "Apri il percorso"),
    "ex1_t": ("Centrale to Lima, 5 km/h", "Da Centrale a Lima, 5 km/h"),
    "ex1_d": ("At normal speed, going on foot arrives before the metro.", "A velocità normale, a piedi si arriva prima che in metro."),
    "ex2_t": ("Centrale to Lima, 1 km/h", "Da Centrale a Lima, 1 km/h"),
    "ex2_d": ("Same trip, slower: the route switches to an accessible metro line.", "Stesso tragitto, più lento: il percorso passa a una linea della metro accessibile."),
    "ex3_t": ("A short walk in the centre", "Un breve tratto in centro"),
    "ex3_d": ("On foot in the city centre, with barriers, facilitators and infrastructure on the map.", "A piedi in centro, con barriere, facilitatori e infrastrutture sulla mappa."),
    "ex4_t": ("Old streets with many kerbs", "Vie antiche con molti cordoli"),
    "ex4_d": ("The fastest path has too many obstacles, so the route is recalculated around them.", "La strada più veloce ha troppi ostacoli, quindi il percorso viene ricalcolato evitandoli."),
    "ex5_t": ("Baracca to Ortomercato, with transit", "Da Baracca all'Ortomercato, con i mezzi"),
    "ex5_d": ("Across the city with accessible metro stations and a timed change.", "Attraverso la città con stazioni accessibili e un cambio con i tempi."),
    "ex6_t": ("Baracca to Ortomercato, no transit", "Da Baracca all'Ortomercato, senza mezzi"),
    "ex6_d": ("The same trip in a wheelchair only, to compare the time.", "Lo stesso tragitto solo in sedia a rotelle, per confrontare il tempo."),
    "mode_wheel": ("Wheelchair", "Sedia a rotelle"),
    "mode_transit": ("Transit allowed", "Con i mezzi"),
    "mode_nontransit": ("No transit", "Senza mezzi"),

    "cov_h2": ("Milan only, for now", "Solo Milano, per ora"),
    "cov_p": ("The route engine uses Milan's public transport timetable and street map. Outside the city it cannot calculate a route.",
              "Il motore dei percorsi usa l'orario dei mezzi e la mappa delle strade di Milano. Fuori città non può calcolare un percorso."),
    "cta_h2": ("Save your places and your speed", "Salva i tuoi luoghi e la tua velocità"),
    "cta_p": ("With an account the planner remembers your places and how you move.", "Con un account il planner ricorda i tuoi luoghi e come ti muovi."),

    "footer_about": ("OpenAccessMap plans routes for people with reduced mobility in Milan.", "OpenAccessMap calcola percorsi per persone con mobilità ridotta a Milano."),
    "footer_pages": ("Pages", "Pagine"),
    "footer_data": ("Data", "Dati"),
    "footer_osm": ("Map data © OpenStreetMap contributors, ODbL.", "Dati della mappa © contributori di OpenStreetMap, ODbL."),
    "footer_engines": ("Routing: OpenTripPlanner and openrouteservice.", "Calcolo: OpenTripPlanner e openrouteservice."),
    "nav_a11y": ("Accessibility", "Accessibilità"),
    "nav_privacy": ("Privacy", "Privacy"),

    # ---- accesso
    "login_h1": ("Log in", "Accedi"),
    "login_p": ("Use your username and password.", "Usa il tuo nome utente e la password."),
    "f_username": ("Username", "Nome utente"),
    "f_email": ("Email", "Email"),
    "f_password": ("Password", "Password"),
    "f_password_hint": ("At least 8 characters.", "Almeno 8 caratteri."),
    "show_password": ("Show", "Mostra"),
    "hide_password": ("Hide", "Nascondi"),
    "login_btn": ("Log in", "Accedi"),
    "no_account": ("No account yet?", "Non hai un account?"),
    "signup_h1": ("Create an account", "Crea un account"),
    "signup_p": ("Your places and settings are saved on this server only.", "Luoghi e impostazioni restano solo su questo server."),
    "f_mobility": ("Your mobility needs (optional)", "Le tue esigenze di mobilità (facoltativo)"),
    "f_mobility_hint": ("Free text, only you can see it.", "Testo libero, lo vedi solo tu."),
    "signup_btn": ("Create account", "Crea l'account"),
    "have_account": ("Already have an account?", "Hai già un account?"),
    "err_user_not_found": ("No account with this username.", "Nessun account con questo nome utente."),
    "err_wrong_password": ("Wrong password.", "Password sbagliata."),
    "err_required": ("Username, email and password are required.", "Nome utente, email e password sono obbligatori."),
    "err_password_long": ("The password can have at most 72 bytes.", "La password può avere al massimo 72 byte."),
    "err_csrf": ("The form expired. Go back, reload the page and try again.", "Il modulo è scaduto. Torna indietro, ricarica la pagina e riprova."),
    "err_title": ("Something went wrong", "Qualcosa non ha funzionato"),
    "err_password_short": ("The password needs at least 8 characters.", "La password deve avere almeno 8 caratteri."),
    "err_username_taken": ("This username is already used.", "Questo nome utente è già usato."),
    "err_email_taken": ("This email is already used.", "Questa email è già usata."),
    "ok_signup": ("Account created. You can log in now.", "Account creato. Ora puoi accedere."),
    "ok_welcome": ("Welcome, {name}.", "Ciao, {name}."),
    "ok_logout": ("You are logged out.", "Sei uscito."),
    "need_login": ("Log in to use the planner.", "Accedi per usare il planner."),

    # ---- home
    "home_h1": ("Hello, {name}.", "Ciao, {name}."),
    "home_where": ("Where are you going?", "Dove vai?"),
    "home_saved": ("Saved places", "Luoghi salvati"),
    "home_no_saved": ("No saved places yet. Save one while planning a route, or add it in Places.",
                      "Nessun luogo salvato. Salvane uno mentre calcoli un percorso, o aggiungilo in Luoghi."),
    "home_go_from": ("Start here", "Parti da qui"),
    "home_go_to": ("Go here", "Vai qui"),
    "home_prefs": ("How you move", "Come ti muovi"),
    "home_edit": ("Edit", "Modifica"),
    "home_manage": ("Manage places", "Gestisci i luoghi"),

    # ---- planner
    "plan_h1": ("Plan a route", "Calcola un percorso"),
    "f_from": ("From", "Partenza"),
    "f_to": ("To", "Arrivo"),
    "f_address_ph": ("Address in Milan", "Indirizzo a Milano"),
    "search": ("Search", "Cerca"),
    "swap": ("Swap start and arrival", "Inverti partenza e arrivo"),
    "saved_short": ("Saved", "Salvati"),
    "save_place": ("Save this place", "Salva questo luogo"),
    "f_place_name": ("Name", "Nome"),
    "opts_h": ("How you move", "Come ti muovi"),
    "opt_wheel": ("Wheelchair", "Sedia a rotelle"),
    "opt_wheel_hint": ("Only accessible stations; obstacles are shown on the map.", "Solo stazioni accessibili; gli ostacoli sono mostrati sulla mappa."),
    "opt_foot": ("No public transport", "Senza mezzi pubblici"),
    "opt_foot_hint": ("The whole route on foot or in the wheelchair.", "Tutto il percorso a piedi o in sedia a rotelle."),
    "opt_speed": ("Speed", "Velocità"),
    "opt_speed_hint": ("The speed you usually keep.", "La velocità che tieni di solito."),
    "find_route": ("Find route", "Calcola il percorso"),
    "calculating": ("Calculating the route. This can take some seconds.", "Calcolo il percorso. Può richiedere qualche secondo."),
    "geo_searching": ("Searching…", "Cerco…"),
    "geo_none": ("No address found in Milan.", "Nessun indirizzo trovato a Milano."),
    "geo_error": ("Address search is not available right now.", "La ricerca degli indirizzi non è disponibile ora."),
    "geo_results": ("{n} results", "{n} risultati"),
    "selected": ("Selected", "Selezionato"),
    "map_preview": ("Map preview of start and arrival", "Anteprima sulla mappa di partenza e arrivo"),
    "err_pick_from": ("Choose a start address from the list.", "Scegli un indirizzo di partenza dall'elenco."),
    "err_pick_to": ("Choose an arrival address from the list.", "Scegli un indirizzo di arrivo dall'elenco."),
    "err_bad_coords": ("The selected place has invalid coordinates.", "Il luogo scelto ha coordinate non valide."),
    "err_fav_invalid": ("That saved place no longer exists.", "Quel luogo salvato non esiste più."),
    "err_label_exists": ("You already have a place called {label}.", "Hai già un luogo chiamato {label}."),
    "err_speed": ("Speed must be between 0.5 and 10 km/h.", "La velocità deve essere tra 0,5 e 10 km/h."),
    "err_otp": ("The route engine is not available. Try again in a few minutes.", "Il motore dei percorsi non è disponibile. Riprova tra qualche minuto."),
    "err_outside": ("This route goes too far outside Milan. OpenAccessMap covers Milan only.", "Questo percorso esce troppo da Milano. OpenAccessMap copre solo Milano."),
    "err_route": ("The route could not be calculated. Try different points or settings.", "Il percorso non si può calcolare. Prova altri punti o impostazioni."),
    "err_details": ("Technical details", "Dettagli tecnici"),

    # ---- risultato
    "res_h1": ("Your route", "Il tuo percorso"),
    "res_example": ("Example route", "Percorso d'esempio"),
    "res_total": ("{min} min", "{min} min"),
    "res_legs": ("Legs", "Tratti"),
    "res_from_to": ("{a} to {b}", "da {a} a {b}"),
    "res_line": ("Line", "Linea"),
    "res_settings": ("Settings used", "Impostazioni usate"),
    "res_start": ("Start", "Partenza"),
    "res_arrival": ("Arrival", "Arrivo"),
    "res_requested": ("Requested at", "Richiesto alle"),
    "res_new": ("New route", "Nuovo percorso"),
    "res_map": ("Route map", "Mappa del percorso"),
    "res_legend": ("On the map", "Sulla mappa"),
    "lg_route": ("Route", "Percorso"),
    "lg_barrier": ("Barrier", "Barriera"),
    "lg_facilitator": ("Facilitator, such as a ramp or lift", "Facilitatore, per esempio rampa o ascensore"),
    "lg_infra": ("Infrastructure, such as a toilet or bench", "Infrastruttura, per esempio bagno o panchina"),
    "lg_streetview": ("Open an obstacle on the map to get its Street View link.", "Apri un ostacolo sulla mappa per avere il link a Street View."),
    "yes": ("Yes", "Sì"),
    "no": ("No", "No"),
    "m_FOOT_wheel": ("Wheelchair", "Sedia a rotelle"),
    "m_FOOT": ("On foot", "A piedi"),
    "m_BUS": ("Bus", "Bus"),
    "m_TRAM": ("Tram", "Tram"),
    "m_METRO": ("Metro", "Metro"),
    "m_RAIL": ("Train", "Treno"),
    "m_OTHER": ("Transit", "Mezzo"),
    "minutes": ("min", "min"),

    # ---- profilo
    "prof_h1": ("Profile", "Profilo"),
    "prof_account": ("Account", "Account"),
    "prof_prefs": ("Default settings for new routes", "Impostazioni predefinite per i nuovi percorsi"),
    "save_changes": ("Save changes", "Salva le modifiche"),
    "prof_password": ("Change password", "Cambia password"),
    "f_current_password": ("Current password", "Password attuale"),
    "f_new_password": ("New password", "Nuova password"),
    "f_confirm_password": ("Repeat new password", "Ripeti la nuova password"),
    "change_password": ("Change password", "Cambia password"),
    "err_password_mismatch": ("The two new passwords are different.", "Le due nuove password sono diverse."),
    "err_current_wrong": ("The current password is wrong.", "La password attuale è sbagliata."),
    "ok_saved": ("Changes saved.", "Modifiche salvate."),
    "ok_password": ("Password changed.", "Password cambiata."),
    "prof_delete": ("Delete account", "Elimina l'account"),
    "prof_delete_p": ("This removes your account and your saved places. It cannot be undone.", "Elimina l'account e i luoghi salvati. Non si può annullare."),
    "f_confirm_username": ("Type your username to confirm", "Scrivi il tuo nome utente per confermare"),
    "delete_btn": ("Delete account", "Elimina l'account"),
    "err_confirm_username": ("The username does not match.", "Il nome utente non corrisponde."),
    "ok_deleted": ("Your account has been deleted.", "Il tuo account è stato eliminato."),
    "member_since": ("Account created on {d}", "Account creato il {d}"),

    # ---- luoghi
    "places_h1": ("Saved places", "Luoghi salvati"),
    "places_p": ("Places you can pick as start or arrival.", "Luoghi da scegliere come partenza o arrivo."),
    "places_add": ("Add a place", "Aggiungi un luogo"),
    "places_add_btn": ("Save place", "Salva il luogo"),
    "places_empty": ("No saved places yet.", "Nessun luogo salvato."),
    "rename": ("Rename", "Rinomina"),
    "delete": ("Delete", "Elimina"),
    "ok_place_added": ("Place saved.", "Luogo salvato."),
    "ok_place_renamed": ("Place renamed.", "Luogo rinominato."),
    "ok_place_deleted": ("Place deleted.", "Luogo eliminato."),
    "err_place_name": ("Give the place a name.", "Dai un nome al luogo."),
    "err_pick_place": ("Choose an address from the list.", "Scegli un indirizzo dall'elenco."),

    # ---- pagine informative
    "how_page_h1": ("How OpenAccessMap works", "Come funziona OpenAccessMap"),
    "a11y_h1": ("Accessibility statement", "Dichiarazione di accessibilità"),
    "privacy_h1": ("Privacy", "Privacy"),
    "nf_h1": ("This page does not exist.", "Questa pagina non esiste."),
    "nf_p": ("The address may be wrong or the page was moved.", "L'indirizzo può essere sbagliato o la pagina è stata spostata."),
    "nf_back": ("Back to the start", "Torna all'inizio"),
}


def get_lang() -> str:
    lang = session.get("lang")
    if lang in LANGS:
        return lang
    best = request.accept_languages.best_match(LANGS) if request else None
    return best or DEFAULT_LANG


def t(key: str, **kw) -> str:
    pair = S.get(key)
    if pair is None:
        return key
    text = pair[1] if get_lang() == "it" else pair[0]
    return text.format(**kw) if kw else text


def fmt_int(n) -> str:
    """Migliaia con la virgola in inglese, col punto in italiano."""
    try:
        s = f"{int(n):,}"
    except (TypeError, ValueError):
        return str(n)
    return s.replace(",", ".") if get_lang() == "it" else s


def init_app(app):
    @app.context_processor
    def _inject():
        return {"t": t, "lang": get_lang(), "fmt_int": fmt_int}
