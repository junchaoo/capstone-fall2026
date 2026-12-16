"""
login helper for routes that need to know who is logged in
get_current_email reads the login token sent by the react app
and returns the users email if the token is missing, wrong or expired
"""

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

from auth import ALGORITHM, SECRET_KEY

#adds an "Authorize" button on /docs, so you can paste a token and test these routes
bearer = HTTPBearer(auto_error=False)


def get_current_email(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> str:
    if credentials is None:
        raise HTTPException(status_code=401, detail="You need to log in first.")
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Your login expired. Please log in again.")
    email = payload.get("sub")
    if not email:
        raise HTTPException(status_code=401, detail="Invalid login token.")
    return email