"""הכתיב של השם שושנה בכל טקסט שנשלח להקלטה: sho-SHA-na, כפי שיותם בחר באוזן ב-24/12."""
NAME, OLD = "שׁוֹשאנה", ("שׁוֹשַׁנָּה", "שושנה")


def fix(text):
    for o in OLD:
        text = text.replace(o, NAME)
    return text
