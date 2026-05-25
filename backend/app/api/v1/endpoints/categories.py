from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import get_current_user
from app.db.session import get_db
from app.models.category import Category as CategoryModel
from app.models.user import User
from app.schemas.category import Category, CategoryCreate, CategoryBudgetUpdate


router = APIRouter()


@router.get("/", response_model=List[Category])
def list_categories(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(CategoryModel)
        .filter(CategoryModel.user_id == current_user.id)
        .order_by(CategoryModel.name)
        .all()
    )


@router.post("/", response_model=Category, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    existing = (
        db.query(CategoryModel)
        .filter(CategoryModel.user_id == current_user.id, CategoryModel.name == payload.name)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Category with this name already exists",
        )
    category = CategoryModel(user_id=current_user.id, name=payload.name, type=payload.type)
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.patch("/{category_id}/budget", response_model=Category)
def update_category_budget(
    category_id: int,
    payload: CategoryBudgetUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    category = (
        db.query(CategoryModel)
        .filter(CategoryModel.id == category_id, CategoryModel.user_id == current_user.id)
        .first()
    )
    if not category:
        raise HTTPException(status_code=404, detail="Category not found")
    category.monthly_budget = payload.monthly_budget
    db.commit()
    db.refresh(category)
    return category
